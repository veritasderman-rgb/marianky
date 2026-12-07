"""Týdenní běh — spouští se v neděli ráno.

Orchestruje sběrače a vypíše souhrn. Běh je inkrementální: sběrače berou
jen to, co přibylo od minule, a využívají diskovou cache.

Zásada, kvůli které to celé stojí za to: když zdroj selže, běh to NAHLÁSÍ
a vydání to uvede. Rozdíl mezi "tento týden se nic nedělo" a "nepodařilo
se načíst" je to jediné, co dělá takový přehled důvěryhodným.
"""
from __future__ import annotations

import argparse
import importlib
import sys
import traceback
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from lib.core import ROOT, KrokPreskocen, uloz  # noqa: E402

# (modul, popis, povinný)
# Povinný krok, který selže, shodí běh na nenulový návratový kód —
# vydání bez usnesení nemá smysl vydávat. Nepovinný jen chybí.
KROKY: list[tuple[str, str, bool]] = [
    ("scrapers.usneseni",  "Usnesení rady a zastupitelstva", True),
    ("scrapers.hlasovani", "Jmenovitá hlasování",            True),
    ("scrapers.muml",      "Web města, deska, akce",         True),
    ("scrapers.snapshoty", "Hlídání změn na webu města",     False),
    # Dvě půlky téhož zdroje: _api sklízí SMLOUVY přes REST (plné pokrytí),
    # hlidac normalizuje dotace/zakázky/statistiky z ruční .psv sklizně.
    # Nesmí se prohodit ani sloučit — hlidac dřív smlouvy taky zapisoval
    # a přepsal jich 6 943 čtyřmi sty (viz komentář v scrapers/hlidac.py).
    ("scrapers.hlidac_api", "Registr smluv (plná sklizeň přes API)", True),
    # NEPOVINNÝ: jen převádí RUČNÍ sklizeň (`.cache/hlidac/*.psv`), kterou
    # dělá model přes MCP, ne tenhle běh. V CI ta sklizeň chybí, takže krok
    # padá vždycky — a jako povinný shodil každý běh v Actions na kód 1:
    # workflow pak data neuložil, ani když se všechno ostatní stáhlo
    # (19. 10. 2026: 64 nových usnesení, 7 193 smluv, nové číslo zpravodaje).
    # Data z minulé ruční sklizně zůstávají v `data/penize/` a sekce je
    # podle data označená jako starší.
    ("scrapers.hlidac",    "Dotace, zakázky, statistiky",    False),
    ("scrapers.zpravodaj", "Nové číslo zpravodaje",          False),
    ("scrapers.media",     "Mediální monitoring",            False),
    ("scrapers.lide",      "Aktualizace osobností",          False),
    ("scrapers.zaznamy",   "Záznamy zastupitelstva",         False),
    ("scrapers.volby",     "Výsledky voleb po okrscích",     False),
    ("scrapers.csu",       "Statistiky ČSÚ o městě",         False),
    ("scrapers.firmy",     "Firmy se sídlem ve městě",       False),
    ("scrapers.podnikatele", "Podnikatelé z rejstříku",      False),
    # Pořadí je závazné: památky používají hranici obce z geodat
    # k dohledání chráněných území. Bez ní proběhnou taky, jen se omezí
    # na to, co uvádí katalog, a napíšou to do logu.
    ("scrapers.geodata",   "Geodata a volební okrsky",       False),
    ("scrapers.pamatky",   "Kulturní památky",               False),
    ("scrapers.uzemni_plan", "Územní plánování",             False),
    ("scrapers.monitor",   "Rozpočet z Monitoru st. pokladny", False),
    # Srovnání čte tytéž extrakty FIN jako monitor — když běží po něm,
    # najde je v cache a nestahuje podruhé.
    ("scrapers.srovnani",  "Srovnání rozpočtů s podobnými městy", False),
    ("scrapers.zaverky",   "Závěrky městských s.r.o. ve sbírce listin", False),
    # Komise jsou místo, kde návrh vzniká dřív, než o něm hlasuje rada.
    # Sběr je pomalý (stovky PDF s tempem šetrným k webu města), proto
    # není povinný — když se nedoběhne, zbytek běhu tím netrpí.
    ("scrapers.komise",    "Komise, výbory a zápisy z jednání", False),
    # Poskytnuté informace podle stovky šestky. Jediný zdroj, kde je vidět
    # POPTÁVKA po informacích, ne jen to, co úřad zveřejnit chtěl.
    ("scrapers.informace106", "Žádosti podle zákona 106/1999", False),
]

# Pořadí je závazné: propojení a řetěz čtou výstup agregace peněz,
# vydání čte úplně všechno, takže musí být poslední.
NAVAZNE: list[tuple[str, str, bool]] = [
    ("pipeline.tagovani",       "Otagování usnesení",           True),
    ("pipeline.clanky",         "Rozbor článků zpravodaje",     False),
    # Dodatky čtou tytéž soubory smluv jako agregace; stojí před ní,
    # aby budoucí zapojení do agregace nemuselo měnit pořadí.
    ("pipeline.dodatky",        "Spojení dodatků se smlouvami", False),
    ("pipeline.agregace_penez", "Agregace peněz po letech",     True),
    ("pipeline.propojeni",      "Propojení lidí, firem a peněz", False),
    ("pipeline.profily",        "Hlasovací profily",            False),
    ("pipeline.retez",          "Řetěz usnesení → smlouva → peníze", False),
    ("pipeline.slibnik",        "Slibník — uložené úkoly a termíny", False),
    # Nesklízí — převádí ruční audit ze sešitu v `web/public/podklady/`.
    # Běží v každém běhu, aby se web nerozešel se sešitem, když se sešit změní.
    ("pipeline.vysvedceni",     "Vysvědčení koalici 2022–2026",  False),
    ("pipeline.ucet_obdobi",    "Účet volebního období",         False),
    # Přehledy rozpočtu čtou výkazy z Monitoru (scrapers.monitor) a srovnání
    # měst (scrapers.srovnani); krytí smlouvami navíc agregaci peněz — proto
    # stojí až tady. (Do 8/2026 tu krok chyběl a přehledy rozpočtu se
    # přepočítávaly jen ručně.)
    ("pipeline.rozpocet",       "Přehledy rozpočtu z Monitoru",  False),
    ("pipeline.dotace_prehled", "Přehled dotací pro město a holding", False),
    ("pipeline.prepis",         "Přepisy jednání",              False),
    # Osa čte výstup řetězu i propojení, proto stojí až za nimi.
    ("pipeline.casova_osa",     "Jednotná časová osa",          False),
    # Web města vrací texty se slepenými slovy („hodinTěšíme“) a sběr je
    # každý týden přinese znovu. Stojí za osou, protože ta texty opisuje,
    # a před vydáním a zprávami, které je čtou.
    ("pipeline.oprav_texty",    "Oprava slepených a zkomolených textů", False),
    ("pipeline.firmy_prehled",  "Přehled firem ve městě",       False),
    ("pipeline.podnikatele_prehled", "Přehled podnikatelů",     False),
    ("pipeline.vydani",         "Sestavení týdenního vydání",   True),
    # Zprávy psané modelem z toho, co se tento týden nasbíralo. Nepovinné:
    # bez klíče k API se krok přeskočí a dřív napsaná fronta vychází dál.
    # Ven je po jedné denně pouští `pipeline.vydavani` z vlastního workflow.
    ("pipeline.zpravy",         "Zprávy z dat (píše model)",    False),
    # Schémata čtou hotové výstupy ostatních modulů i seznam kroků z tohohle
    # souboru. Nejsou povinná: bez nich web funguje, jen stránka /diagramy
    # napíše, že se je nepodařilo spočítat.
    ("pipeline.komise_prehled", "Rozbor zápisů z komisí",       False),
    ("pipeline.informace106_prehled", "Rozbor žádostí o informace", False),
    ("pipeline.retez_komise",   "Řetěz komise → rada",          False),
    ("pipeline.diagramy",       "Schémata projektu a města",    False),
    # Znaky sekcí čtou hotové výstupy VŠECH ostatních modulů — včetně
    # přehledu komisí, žádostí a rejstříku schémat — takže stojí úplně
    # poslední. (Dřív běžely dřív a znaky těch sekcí byly o týden pozadu.)
    # Jediný háček: diagram „zdroje“ si ze znaků bere popisky sekcí, čte je
    # tedy z minulého běhu; je to jen doprovodný text uzlu a chybějící
    # popisek diagram snese. Nejsou povinné: web bez nich funguje, jen
    # dlaždice rozcestníku nemají obrázek dat.
    ("pipeline.znaky_sekci",    "Znaky sekcí pro rozcestník",   False),
]


def bez_cest(text: str) -> str:
    """Vyhodí z chybové hlášky absolutní cestu k repozitáři.

    Hláška jde do `beh.json` a odtud na titulní stranu webu. Cesta runneru
    (`/home/runner/work/…`) tam čtenáři nic neřekne a o prostředí běhu
    prozrazuje víc, než je potřeba — stačí cesta od kořene projektu.
    """
    return text.replace(str(ROOT) + "/", "").replace(str(ROOT), ".")


def spust_krok(modul: str, popis: str, povinny: bool) -> dict:
    print(f"\n▸ {popis}  ({modul})", flush=True)
    vysledek = {"modul": modul, "popis": popis, "povinny": povinny}
    try:
        m = importlib.import_module(modul)
    except ModuleNotFoundError:
        print(f"  … modul {modul} zatím neexistuje, přeskakuji", flush=True)
        return {**vysledek, "stav": "chybi_modul"}

    if not hasattr(m, "main"):
        return {**vysledek, "stav": "chybi_main"}

    # Moduly si samy parsují argumenty přes argparse, tedy čtou sys.argv.
    # Bez téhle výměny by `run_tyden.py --bez-sberu` spadlo uvnitř modulu na
    # "unrecognized arguments: --bez-sberu" — přepínač patří rutině, ne jemu.
    puvodni_argv = sys.argv
    sys.argv = [modul.replace(".", "/") + ".py"]
    try:
        navrat = m.main()
        # Část modulů (monitor, srovnani, muml…) nehází výjimku, ale vrací
        # nenulový kód. Do 9/2026 se to tu zahazovalo a selhaný sběr stál
        # v souhrnu jako „ok" — web pak ukazoval minulá data jako čerstvá.
        if isinstance(navrat, int) and not isinstance(navrat, bool) and navrat != 0:
            print(f"  … skončil s návratovým kódem {navrat}", flush=True)
            return {**vysledek, "stav": "selhal", "chyba": f"návratový kód {navrat}"}
        return {**vysledek, "stav": "ok"}
    except KrokPreskocen as e:
        # Vědomé vynechání, ne porucha: krok nemá v tomhle prostředí z čeho
        # běžet (viz lib.core.KrokPreskocen). Web to ukáže jako „přeskočen“.
        print(f"  … přeskočeno: {e}", flush=True)
        return {**vysledek, "stav": "preskoceno", "duvod": bez_cest(str(e))[:300]}
    except SystemExit as e:
        if e.code:
            print(f"  … skončil s kódem {e.code}", flush=True)
            return {**vysledek, "stav": "selhal", "chyba": f"SystemExit {e.code}"}
        return {**vysledek, "stav": "ok"}
    except Exception as e:  # noqa: BLE001
        print(f"  CHYBA: {e}", flush=True)
        traceback.print_exc(limit=3)
        return {**vysledek, "stav": "selhal", "chyba": bez_cest(str(e))[:300]}
    finally:
        sys.argv = puvodni_argv


def main() -> int:
    p = argparse.ArgumentParser(description="Týdenní běh projektu Naše Mariánky v přehledech")
    p.add_argument("--jen", nargs="*", help="Spustit jen vyjmenované moduly")
    p.add_argument("--bez-sberu", action="store_true", help="Přeskočit sběr, jen přepočítat")
    args = p.parse_args()

    zacatek = datetime.now(timezone.utc)
    dnes = zacatek.date()
    obdobi_od = dnes - timedelta(days=7)

    print("=" * 64)
    print("  NAŠE MARIÁNKY V PŘEHLEDECH — týdenní běh")
    print(f"  období {obdobi_od.strftime('%-d. %-m.')} – {dnes.strftime('%-d. %-m. %Y')}")
    print("=" * 64)

    vysledky = []
    plan = ([] if args.bez_sberu else KROKY) + NAVAZNE
    if args.jen:
        plan = [k for k in plan if any(j in k[0] for j in args.jen)]

    for modul, popis, povinny in plan:
        vysledky.append(spust_krok(modul, popis, povinny))

    # ---- souhrn ----
    ok = [v for v in vysledky if v["stav"] == "ok"]
    selhalo = [v for v in vysledky if v["stav"] == "selhal"]
    chybi = [v for v in vysledky if v["stav"] == "chybi_modul"]
    preskoceno = [v for v in vysledky if v["stav"] == "preskoceno"]
    kriticke = [v for v in selhalo if v["povinny"]]

    print("\n" + "=" * 64)
    print(f"  hotovo: {len(ok)}   selhalo: {len(selhalo)}   "
          f"přeskočeno: {len(preskoceno)}   chybí modul: {len(chybi)}")
    for v in preskoceno:
        print(f"   – {v['popis']}: {v.get('duvod', '')[:90]}")
    for v in selhalo:
        znacka = "!!" if v["povinny"] else " ·"
        print(f"  {znacka} {v['popis']}: {v.get('chyba', '')[:90]}")
    if kriticke:
        print("\n  POZOR: selhal povinný zdroj. Vydání musí u dotčené sekce")
        print("  explicitně uvést, že data chybí — nesmí vypadat, že se nic nedělo.")
    print("=" * 64)

    konec = datetime.now(timezone.utc)
    souhrn = {
        "datum": dnes.isoformat(),
        "obdobi_od": obdobi_od.isoformat(),
        "obdobi_do": dnes.isoformat(),
        # Začátek a konec běhu, aby se logy modulů (mají vlastní `zacatek`)
        # daly spárovat s tímhle během a ne s ručním spuštěním modulu o pár
        # hodin později, které log téhož jména přepíše.
        "zacatek": zacatek.isoformat(),
        "konec": konec.isoformat(),
        "trvani_s": round((konec - zacatek).total_seconds(), 1),
        # Režim běhu se zapisuje, aby šlo z logu poznat cílený nebo
        # přepočtový běh od úplného. Bez toho by se `--jen usneseni` četlo
        # jako běh, ve kterém všechno ostatní chybí bez důvodu.
        "rezim": {"bez_sberu": bool(args.bez_sberu), "jen": list(args.jen or [])},
        "kroky": vysledky,
        "uspech": not kriticke,
    }
    uloz(f"logy/{dnes.isoformat()}/beh.json", souhrn)

    return 1 if kriticke else 0


if __name__ == "__main__":
    raise SystemExit(main())
