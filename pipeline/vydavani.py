"""Denní vydávání zpráv z fronty.

`pipeline.zpravy` jednou týdně zprávy napíše a každé určí den. Tenhle modul
běží každé ráno a dělá dvě věci, schválně oddělené:

    --uvolnit   zprávy, jejichž den nastal, zapíše do `zpravy/vydano.json`.
                Web ukazuje jen to, co je v tomhle souboru; zápis se
                commitne a tím se web přestaví.
    --kanaly    až je zpráva na webu opravdu vidět, pošle ji dál:
                příspěvek na Facebook a jednou týdně souhrn přes Brevo.

Pořadí je závazné. Facebook si náhled odkazu stáhne v okamžiku zveřejnění —
kdyby příspěvek odešel před přestavěním webu, ukazoval by stránku 404.

Kanál bez přístupových údajů se zapíše jako „nenastaveno“ a nic se neděje.
Kanál, který selhal, se zkouší znovu další tři dny.

    python3 -m pipeline.vydavani --uvolnit
    python3 -m pipeline.vydavani --kanaly
    python3 -m pipeline.vydavani --brevo-atributy   # jednorázově po napojení Breva
"""
from __future__ import annotations

import argparse
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from lib import kanaly  # noqa: E402
from lib.core import Log, nacti, nacti_config, uloz  # noqa: E402
from pipeline.zpravy import nacti_clanky  # noqa: E402

PRAHA = ZoneInfo("Europe/Prague")
ZKOUSET_DNI = 3


def _tyden_rozesilky(ted: datetime, den_v_tydnu: int) -> str | None:
    """Týden, za který smí dnes odejít týdenní rozesílka, jinak None.

    Rozesílka smí odejít v určený den, nebo den po něm. Cron `30 5 * * *` se
    na GitHubu spouští o 5 až 18 hodin později: pondělní běh 14. 12. 2026
    začal až v úterý 00:09 pražského času a při přesné shodě dne by souhrn
    ten týden neodešel vůbec. Týden se počítá z určeného dne, ne z dneška,
    takže zpožděný běh nezaloží rozesílku podruhé. Dvojí odeslání hlídá
    záznam s klíčem `tyden`.
    """
    zpozdeni = (ted.weekday() - den_v_tydnu) % 7
    if zpozdeni > 1:
        return None
    rok, tyden, _ = (ted - timedelta(days=zpozdeni)).isocalendar()
    return f"{rok}-T{tyden:02d}"


def _ted() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _nacti_vydano() -> dict:
    return nacti("zpravy/vydano.json") or {"generovano": None, "vydano": [], "souhrny": []}


def _uloz_vydano(v: dict) -> None:
    v["generovano"] = _ted()
    v.setdefault("souhrny", [])
    uloz("zpravy/vydano.json", v)


def uvolnit(log: Log) -> int:
    dnes = datetime.now(PRAHA).date().isoformat()
    v = _nacti_vydano()
    venku = {x["id"] for x in v["vydano"]}
    nove = [c for c in sorted(nacti_clanky(), key=lambda c: (c["zverejnit"], c["id"]))
            if c["id"] not in venku and c["zverejnit"] <= dnes
            # Zpráva, která čeká na schválení v redakci (/redakce), ven nesmí,
            # ani když už její den přišel.
            and (c.get("kontrola") or {}).get("korektura") == "ok"]
    for c in nove:
        v["vydano"].append({"id": c["id"], "vydano": _ted(), "kanaly": {"web": {"stav": "ok"}}})
        log.info("vydáno", id=c["id"])
        log.pricti()
    if nove:
        _uloz_vydano(v)
    else:
        log.info("dnes nemá vyjít žádná zpráva")
    return len(nove)


def _facebook(v: dict, clanky: dict[str, dict], cfg: dict, log: Log) -> bool:
    zmena = False
    od = (datetime.now(timezone.utc) - timedelta(days=ZKOUSET_DNI)).isoformat()
    cekajici = [x for x in v["vydano"] if x["vydano"] >= od and x["id"] in clanky
                and (x["kanaly"].get("facebook") or {}).get("stav") not in ("ok", "preskoceno")]
    if not cekajici:
        return False
    if not (cfg["facebook"].get("zapnuto") and kanaly.facebook_nastaven()):
        for x in cekajici:
            if x["kanaly"].get("facebook") != {"stav": "nenastaveno"}:
                x["kanaly"]["facebook"] = {"stav": "nenastaveno"}
                zmena = True
        log.info("Facebook není nastaven, příspěvky se neposílají")
        return zmena

    for x in cekajici:
        c = clanky[x["id"]]
        odkaz = f"{cfg['web']}/zpravy/{c['id']}"
        if not kanaly.web_je_venku(odkaz, cfg["facebook"].get("cekat_na_web_min", 12)):
            x["kanaly"]["facebook"] = {"stav": "ceka", "duvod": "zpráva ještě není na webu vidět", "kdy": _ted()}
            log.info("web zprávu ještě nevrací, Facebook počká na příští běh", id=c["id"])
        else:
            try:
                pid = kanaly.facebook_prispevek(c["kratce"]["facebook"], odkaz)
                x["kanaly"]["facebook"] = {"stav": "ok", "prispevek": pid, "kdy": _ted()}
                log.info("Facebook: zveřejněno", id=c["id"])
            except kanaly.KanalSelhal as e:
                x["kanaly"]["facebook"] = {"stav": "selhal", "duvod": str(e), "kdy": _ted()}
                log.chyba(f"Facebook u {c['id']}: {e}")
        zmena = True
    return zmena


def _brevo(v: dict, clanky: dict[str, dict], cfg: dict, log: Log) -> bool:
    b = cfg["brevo"]
    ted = datetime.now(PRAHA)
    tyden = _tyden_rozesilky(ted, b.get("den_v_tydnu", 0))
    if tyden is None or any(s["tyden"] == tyden for s in v.get("souhrny") or []):
        return False
    if not (b.get("zapnuto") and kanaly.brevo_nastaveno(cfg)):
        log.info("Brevo není nastaveno, souhrn se neposílá")
        return False

    od = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    zpravy = [clanky[x["id"]] for x in v["vydano"] if x["vydano"] >= od and x["id"] in clanky]
    if not zpravy:
        log.info("za poslední týden nevyšla žádná zpráva, souhrn se neposílá")
        return False
    nazvy = {t["id"]: t.get("nazev") or t["id"] for t in nacti_config("tagy.json")["tagy"]}
    try:
        vysledek = kanaly.brevo_souhrn(list(reversed(zpravy)), cfg, nazvy, tyden)
        log.info("Brevo: souhrn založen", **vysledek)
    except kanaly.KanalSelhal as e:
        # Nezapisuje se do `souhrny`, takže se zkusí znovu při dalším běhu téhož dne;
        # další den už ne — souhrn o den později by přišel dvakrát za sebou.
        log.chyba(f"Brevo: {e}")
        return False
    v.setdefault("souhrny", []).append({"tyden": tyden, "kdy": _ted(), "zprav": len(zpravy), **vysledek})
    return True


def _resend(v: dict, clanky: dict[str, dict], cfg: dict, log: Log) -> bool:
    """Týdenní e-mail odběratelům: zprávy týdne a odkaz na poslední týdenní přehled."""
    r = cfg.get("resend") or {}
    ted = datetime.now(PRAHA)
    tyden = _tyden_rozesilky(ted, r.get("den_v_tydnu", 0))
    if tyden is None or any(s["tyden"] == tyden for s in v.get("emaily") or []):
        return False
    if not (r.get("zapnuto") and kanaly.resend_nastaveno(cfg)):
        log.info("Resend není nastaven, týdenní e-mail se neposílá")
        return False

    od = datetime.now(timezone.utc) - timedelta(days=7)
    zpravy = [clanky[x["id"]] for x in v["vydano"] if x["vydano"] >= od.isoformat() and x["id"] in clanky]
    index = nacti("vydani/index.json", []) or []
    vydani = index[0] if index and str(index[0].get("datum", "")) >= od.date().isoformat() else None
    if not zpravy and not vydani:
        log.info("za poslední týden nevyšla zpráva ani týdenní přehled, e-mail se neposílá")
        return False
    try:
        vysledek = kanaly.resend_souhrn(list(reversed(zpravy)), vydani, cfg, tyden)
        log.info("Resend: týdenní e-mail založen", **vysledek)
    except kanaly.KanalSelhal as e:
        # Stejně jako u Breva: nezapíše se, takže se zkusí znovu při dalším běhu téhož dne.
        log.chyba(f"Resend: {e}")
        return False
    v.setdefault("emaily", []).append({"tyden": tyden, "kdy": _ted(), "zprav": len(zpravy), **vysledek})
    return True


def rozeslat(log: Log) -> None:
    cfg = nacti_config("zpravy.json")
    v = _nacti_vydano()
    clanky = {c["id"]: c for c in nacti_clanky()}
    zmena = _facebook(v, clanky, cfg, log)
    zmena = _brevo(v, clanky, cfg, log) or zmena
    zmena = _resend(v, clanky, cfg, log) or zmena
    if zmena:
        _uloz_vydano(v)


def main() -> int:
    p = argparse.ArgumentParser(description="Denní vydávání zpráv z fronty")
    p.add_argument("--uvolnit", action="store_true", help="zapsat dnešní zprávy mezi vydané")
    p.add_argument("--kanaly", action="store_true", help="poslat vydané zprávy na Facebook a do newsletteru")
    p.add_argument("--brevo-atributy", action="store_true", help="založit v Brevu atributy témat")
    args = p.parse_args()

    if args.brevo_atributy:
        cfg = nacti_config("zpravy.json")
        temata = [t["id"] for t in nacti_config("tagy.json")["tagy"]]
        nove = kanaly.brevo_zaloz_atributy(temata, cfg["brevo"]["prefix_atributu"])
        print(f"Založeno atributů: {len(nove)}" + (f" ({', '.join(nove)})" if nove else " — všechny už existují"))
        return 0

    log = Log("vydavani")
    # Bez přepínače obojí za sebou — pro ruční spuštění. V Actions běží obě
    # půlky zvlášť, s commitem a přestavěním webu mezi nimi.
    if args.uvolnit or not args.kanaly:
        uvolnit(log)
    if args.kanaly or not args.uvolnit:
        rozeslat(log)
    return 0 if log.uzavri()["uspech"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
