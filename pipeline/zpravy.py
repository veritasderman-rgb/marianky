"""Zprávy psané modelem z dat.

Týdenní běh nasbírá smlouvy, usnesení a nové číslo zpravodaje. Tenhle krok
z toho vybere, co stojí za krátkou zprávu, nechá ji napsat, zkontroluje ji
a zařadí do fronty. Ven ji pak po jedné denně pouští `pipeline.vydavani`.

Pět činností, každá s modelem, který na ni stačí (`config/zpravy.json`):

    1. náměty    — KÓD. Pravidla nad daty: nová smlouva nad částku, bod
                   usnesení s částkou, článek zpravodaje ze zpravodajské rubriky.
    2. třídění   — HAIKU. Ohodnotí, co čtenáře zajímá a co je rutina
                   (energie, bankovní účty, předplatné).
    3. psaní     — SONNET. Z balíčku faktů napíše titulek, perex a tělo.
    4. kontrola  — KÓD (`lib.zpravy_kontrola`). Každé číslo v textu musí být
                   v podkladu; citace doslova; žádný opis zdrojového článku.
       korektura — OPUS. Nezávislé čtení: sedí smysl? Kdo komu platí, co se
                   schválilo, není v textu něco, co podklad neříká?
    5. krátce    — HAIKU. Verze pro Facebook, věta do newsletteru, témata.

Co neprojde kontrolou ani po opravě, NEVYJDE — uloží se do `zamitnute/`
i s důvodem. Zpráva s vymyšleným číslem by stála důvěru celého webu;
jeden den bez zprávy nestojí nic.

    python3 -m pipeline.zpravy             # napsat a zařadit
    python3 -m pipeline.zpravy --nasucho   # jen ukázat náměty, model nevolat
"""
from __future__ import annotations

import argparse
import glob
import json
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Literal, Optional
from zoneinfo import ZoneInfo

from pydantic import BaseModel

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from lib.core import DATA, Log, nacti, nacti_config, platne_tagy, sledovane_subjekty, slug, uloz  # noqa: E402
from lib.modely import Modely, ModelSelhal  # noqa: E402
from lib.zpravy_kontrola import zkontroluj  # noqa: E402

PRAHA = ZoneInfo("Europe/Prague")
ORGANY = {"rada": "Rada města", "zastupitelstvo": "Zastupitelstvo města"}


# --------------------------------------------------------------------------
# Schémata výstupu modelů
# --------------------------------------------------------------------------

class Hodnoceni(BaseModel):
    klic: str
    zajimavost: int
    duvod: str


class Trideni(BaseModel):
    hodnoceni: list[Hodnoceni]


class Odstavec(BaseModel):
    mezititulek: Optional[str]
    text: str


class Clanek(BaseModel):
    titulek: str
    perex: str
    odstavce: list[Odstavec]


class Korektura(BaseModel):
    verdikt: Literal["ok", "vratit", "zamitnout"]
    vyhrady: list[str]


class Kratce(BaseModel):
    facebook: str
    newsletter: str
    temata: list[str]


# --------------------------------------------------------------------------
# Pokyny modelům
# --------------------------------------------------------------------------

POKYN_TRIDENI = """\
Jsi editor občanského zpravodajského webu o Mariánských Lázních. Dostaneš seznam námětů \
(smlouvy z registru smluv, body usnesení, články městského zpravodaje). U každého ohodnoť, \
jak moc stojí za krátkou samostatnou zprávu pro obyvatele města.

Stupnice zajímavosti:
5 = dotýká se hodně lidí nebo jde o velké peníze či viditelnou změnu ve městě (stavba, oprava ulice, škola, doprava, zeleň, památka)
4 = konkrétní věc, kterou si občan dokáže představit a má pro město význam
3 = dá se o tom napsat věcná krátká zpráva
2 = provozní rutina (dodávky energií, pojištění, licence a předplatné softwaru, bankovní účty, běžné objednávky materiálu, nákup jednotlivých divadelních představení)
1 = administrativní nebo technický záznam bez obsahu pro čtenáře; pozvánky, programy akcí, blahopřání, inzerce

Hodnoť jen podle toho, co v námětu je. Vrať hodnocení pro každý klíč přesně jednou; důvod jednou krátkou větou."""

POKYN_PSANI = """\
Píšeš krátké zprávy pro občanský web „Naše Mariánky v přehledech“ o Mariánských Lázních. \
Dostaneš PODKLAD ve formátu JSON — jediný zdroj faktů. Tvým úkolem je napsat z něj věcnou \
zprávu, které rozumí člověk, jenž nikdy nečetl smlouvu ani usnesení.

Proč jsou pravidla přísná: web stojí na tom, že každé číslo má zdroj. Text po tobě čte stroj, \
který porovná všechna čísla s podkladem, a pak nezávislý korektor. Zpráva s údajem navíc nevyjde.

Fakta
- Piš jen to, co je v podkladu. Nepřidávej nic ze svých znalostí o městě, lidech, firmách ani o tom, jak věci obvykle chodí.
- Všechna čísla piš číslicemi a jen ta, která jsou v podkladu. Částku smíš zaokrouhlit na tisíce nebo miliony („120 tisíc korun“, „1,1 milionu korun“). Nic nepočítej: žádné součty, rozdíly, podíly, procenta ani přepočty.
- Nedomýšlej příčiny, záměry ani důsledky. Co podklad neříká, to ve zprávě není.
- Řiď se polem „pokyny“ v podkladu — říká, co je u tohoto námětu jisté a co ne (směr peněz, jistota spojení usnesení se smlouvou, platba uvnitř městských organizací).
- Neuváděj jména soukromých osob, které nejsou podnikateli, dodavateli ani veřejnými činiteli.

Sloh
- Zpravodajsky a věcně. Žádné hodnocení, žádná přídavná jména typu „významný“ nebo „dlouho očekávaný“, žádné otázky, žádné výzvy čtenáři.
- Titulek: jedna věta bez tečky, konkrétní, nejlépe s číslem nebo místem; nejvýš 90 znaků.
- Perex: 1–2 věty, které řeknou to hlavní — kdo, co, za kolik, kdy.
- Tělo: 2–4 odstavce, dohromady 150–280 slov včetně perexu. První odstavec nemá mezititulek (null), u dalších smí být nejvýš jeden nebo dva krátké mezititulky.
- Úřední názvy zakázek a smluv přepiš do běžné češtiny; když název cituješ, tak doslova a v uvozovkách.
- Uveď, odkud informace je (registr smluv, usnesení rady nebo zastupitelstva, Městský zpravodaj a jeho číslo).

Jazyk — ať zpráva nezní jako psaná strojem
- První věta perexu i těla říká, co se stalo: kdo, co, za kolik. Žádný rozjezd („Město se rozhodlo…“, „V Mariánských Lázních se chystá…“), když jde rovnou říct fakt.
- Piš, jak by to řekl soused, který smlouvu četl: „rada schválila“, „firma opraví“, ne „dojde k realizaci“ nebo „předmětem smlouvy je“. Slovesa místo podstatných jmen, činný rod místo trpného.
- Střídej krátké a delší věty. Jedna myšlenka na odstavec.
- Nepoužívej pomlčku uprostřed věty ani dvojtečku před pointou; stačí čárka nebo tečka.
- Vyhni se obratům „nejde jen o…, ale o…“, „v neposlední řadě“, „je třeba dodat“, „zároveň“ na začátku každé věty a výčtům po třech, když věci nejsou tři.
- Mezititulek říká konkrétní věc z podkladu, ne nálepku („Podrobnosti“, „Co bude dál“).
- Poslední odstavec končí faktem z podkladu (termín, zdroj, další krok uvedený v podkladu). Žádné shrnutí, žádné „uvidíme“, žádné poučení.

Zdrojem je článek zpravodaje (podklad obsahuje „clanek“)
- Převezmi fakta, ne formulace. Celý text napiš vlastními slovy; nesmí v něm zůstat souvislý kus původního textu.
- Nepřebírej chválu, sebehodnocení ani reklamní obraty zdroje.
- Citovat smíš nejvýš jednu větu, doslova, v uvozovkách a s uvedením, kdo ji řekl.

Výstupem je titulek, perex a odstavce."""

POKYN_KOREKTURY = """\
Jsi korektor faktů občanského webu o Mariánských Lázních. Dostaneš PODKLAD (JSON, jediný zdroj \
faktů) a ZPRÁVU, kterou z něj napsal jiný model. Čísla už strojově prošla; ty hlídáš smysl. \
Web stojí na důvěře, takže v pochybnosti zprávu nepouštěj.

Projdi zprávu tvrzení po tvrzení a ověř proti podkladu:
- Kdo je kdo: objednatel a dodavatel nejsou prohozeni; kdo komu platí, je uvedeno jen tehdy, když to podklad dovoluje.
- Co se stalo: schváleno, uzavřeno, objednáno, plánováno — sloveso a čas odpovídají podkladu. Plán není hotová věc.
- Každé číslo patří k té věci, ke které ho text přiřazuje (částka, datum, počet).
- Spojení usnesení se smlouvou je podáno s jistotou, kterou připouští pole „pokyny“.
- V textu není nic, co podklad neobsahuje: příčiny, souvislosti, hodnocení, údaje o lidech a firmách.
- Text dodržuje vše, co ukládá pole „pokyny“.
- U článku ze zpravodaje: nejde o opis; případná citace má správně uvedeného autora.
- Titulek a perex neslibují víc, než je v těle a v podkladu.

Verdikt:
- „ok“ — vše sedí. Drobnosti slohu neřeš.
- „vratit“ — je tam věcná chyba nebo tvrzení navíc, které jde opravit přepsáním. Do výhrad napiš přesně, co je špatně a jak to má být podle podkladu.
- „zamitnout“ — podklad na poctivou zprávu nestačí, nebo by zpráva mohla poškodit soukromou osobu.

Výhrady piš česky, každou jako jednu konkrétní větu. U verdiktu „ok“ je seznam prázdný."""

POKYN_KOREKTURY_KRATCE = """\
Jsi korektor faktů občanského webu o Mariánských Lázních. Dostaneš PODKLAD (JSON, jediný zdroj \
faktů), ZPRÁVU, která už korekturou prošla, a její dvě KRÁTKÉ VERZE: příspěvek na Facebook a větu \
do e-mailu. Krátké verze psal jiný model a půjdou ven samostatně, bez zprávy. Čísla už strojově prošla.

Ověř u obou krátkých verzí, že zkrácením nevznikla chyba: objednatel a dodavatel nejsou prohozeni, \
kdo komu platí, je uvedeno jen tam, kde to uvádí i zpráva, plán není podán jako hotová věc, \
každé číslo patří k téže věci jako ve zprávě a nepřibylo žádné tvrzení, které ve zprávě a podkladu není.

Verdikt „ok“, když obě verze sedí. Jinak „vratit“ a do výhrad přesně, co je špatně. „zamitnout“ nepoužívej."""

POKYN_KRATCE = """\
Dostaneš hotovou zprávu občanského webu o Mariánských Lázních a číselník témat. Připrav:

- facebook: příspěvek na facebookovou stránku webu. 2–3 věcné věty, nejvýš 320 znaků, bez hashtagů, \
bez emoji, bez výzev typu „čtěte více“ (odkaz se přidá sám). Musí dávat smysl i bez článku.
- newsletter: jedna věta do týdenního e-mailu, nejvýš 160 znaků.
- temata: 1–3 identifikátory z číselníku, které zprávu vystihují nejlépe. Jen hodnoty z číselníku.

Používej jen fakta a čísla, která jsou ve zprávě; čísla piš číslicemi a nic nepočítej. \
Piš obyčejnou češtinou a začni tím, co se stalo; žádná pomlčka uprostřed věty, žádné „nejde jen o…“ \
a žádná věta, která jen opakuje titulek."""


# --------------------------------------------------------------------------
# Pomocníci
# --------------------------------------------------------------------------

def kc(castka: float) -> str:
    return f"{round(castka):,}".replace(",", " ") + " Kč"


def cz_datum(iso: str) -> str:
    d = date.fromisoformat(iso[:10])
    return f"{d.day}. {d.month}. {d.year}"


def dnes_v_praze() -> date:
    return datetime.now(PRAHA).date()


def _holding() -> dict[str, str]:
    return {s["ico"]: s["nazev"] for s in sledovane_subjekty(vcetne_mimo_mesto=False)}


def _historie_protistran() -> dict[str, dict]:
    data = nacti("penize/agregace/protistrany.json") or {}
    return {p["ico"]: p for p in data.get("protistrany") or []
            if p.get("ico") and p.get("smer") == "vydaj"}


def _retezy_podle_smlouvy() -> dict[str, dict]:
    poradi = {"vysoka": 0, "stredni": 1}
    out: dict[str, dict] = {}
    for r in (nacti("retez/retezy.json") or {}).get("retezy") or []:
        if r.get("jistota") not in poradi:
            continue  # nízká jistota je domněnka; do zprávy nepatří
        sid = str((r.get("smlouva") or {}).get("id"))
        if sid not in out or poradi[r["jistota"]] < poradi[out[sid]["jistota"]]:
            out[sid] = r
    return out


# --------------------------------------------------------------------------
# 1. Náměty — pravidla nad daty
# --------------------------------------------------------------------------

def _podklad_smlouvy(s: dict, objednatel: dict, holding: dict, historie: dict,
                     retez: dict | None, dnes: date, archiv: bool = False) -> dict:
    ico = s.get("protistrana_ico")
    pokyny: list[str] = []

    if s.get("smer") == "vydaj" and s.get("smer_jistota") == "ze-zdroje":
        pokyny.append("Registr uvádí objednatele jako plátce: objednatel platí protistraně.")
    else:
        pokyny.append("Směr peněz registr neuvádí spolehlivě. NEPIŠ, kdo komu platí — "
                      "piš jen, že strany uzavřely smlouvu v uvedené hodnotě.")
    if ico in holding:
        pokyny.append("Protistrana je sama organizací města (městská firma nebo příspěvková organizace). "
                      "Výslovně uveď, že jde o platbu uvnitř městských organizací, ne cizímu dodavateli.")
    if s.get("vada"):
        pokyny.append("Záznam v registru má podle Hlídače státu formální vadu. Lze to zmínit jednou větou, "
                      "bez domýšlení, o jakou vadu jde.")
    if archiv:
        pokyny.append("Jde o ohlédnutí do archivu, ne o novinku. Hned v perexu uveď rok smlouvy "
                      "a nepiš o ní jako o čerstvé události.")

    podklad: dict = {
        "typ": "archiv" if archiv else "smlouva",
        "dnesni_datum": dnes.isoformat(),
        "zdroj": "registr smluv (přes Hlídač státu)",
        "smlouva": {
            "predmet": s.get("predmet"),
            "castka_czk": s.get("castka_czk"),
            "datum_uzavreni": s.get("datum"),
            "odkaz": s.get("url"),
        },
        "objednatel": {"nazev": objednatel["nazev"], "ico": objednatel["ico"]},
        "protistrana": {"nazev": s.get("protistrana"), "ico": ico},
    }

    h = historie.get(ico or "")
    if h and h.get("smluv", 0) > 1 and not h.get("interni"):
        podklad["protistrana_v_registru"] = {
            "vysvetleni": "Souhrn všech smluv této protistrany s městem a jeho organizacemi v registru smluv.",
            "pocet_smluv": h["smluv"],
            "celkem_czk": h.get("celkem_czk"),
            "prvni_rok": h.get("prvni_rok"),
            "posledni_rok": h.get("posledni_rok"),
        }

    if retez:
        u = retez["usneseni"]
        podklad["usneseni"] = {
            "organ": ORGANY.get(u.get("organ"), u.get("organ")),
            "cislo_usneseni": u.get("cislo_usneseni"),
            "datum": u.get("datum"),
            "nazev_bodu": u.get("nazev"),
            "vysledek": u.get("vysledek"),
            "odkaz": u.get("url"),
            "jistota_spojeni": retez["jistota"],
        }
        if retez["jistota"] == "vysoka":
            pokyny.append("Spojení smlouvy s usnesením je doložené více shodnými údaji. Uveď usnesení "
                          "(orgán, číslo, datum) jako rozhodnutí, na které smlouva navazuje.")
        else:
            pokyny.append("Spojení smlouvy s usnesením je ODHAD se střední jistotou. Uveď usnesení jen "
                          "se slovem „pravděpodobně“ nebo „podle všeho“ a napiš, že jde o odhad.")
    podklad["pokyny"] = pokyny
    return podklad


def _skore_castky(castka: float | None) -> float:
    return float(castka or 0)


def namety_smluv(cfg: dict, dnes: date, pouzite: dict) -> list[dict]:
    n = cfg["namety"]["smlouva"]
    od = (dnes - timedelta(days=n["okno_dni"])).isoformat()
    holding, historie, retezy = _holding(), _historie_protistran(), _retezy_podle_smlouvy()
    videne: set[str] = set()
    out = []
    for f in sorted(glob.glob(str(DATA / "penize" / "smlouvy" / "*.json"))):
        d = json.loads(Path(f).read_text(encoding="utf-8"))
        if d.get("ico") not in holding:
            continue  # sledované subjekty mimo holding (nemocnice) zprávy města netvoří
        for s in d.get("smlouvy") or []:
            sid = str(s.get("id"))
            klic = f"smlouva:{sid}"
            datum = s.get("datum") or ""
            if (klic in pouzite or sid in videne or not (od <= datum <= dnes.isoformat())
                    or s.get("bez_ceny") or (s.get("castka_czk") or 0) < n["nejmene_czk"]):
                continue
            # Bez IČO jde nejspíš o soukromou osobu; do zpráv ji netaháme.
            # Stejné IČO na obou stranách je chyba záznamu, ne smlouva.
            if not s.get("protistrana_ico") or s["protistrana_ico"] == d["ico"]:
                continue
            # Nájmy a prodeje majetku: registr tu směr peněz plete a protistranou
            # bývá soukromý nájemce.
            if s.get("smer_jistota") == "neprukazne":
                continue
            # Platba uvnitř holdingu je v registru dvakrát (u plátce i u příjemce).
            videne.add(sid)
            objednatel = {"nazev": d["nazev"], "ico": d["ico"]}
            out.append({
                "klic": klic, "typ": "smlouva", "skore": _skore_castky(s["castka_czk"]),
                "popis": f"Smlouva: {d['nazev']} × {s.get('protistrana')}, {kc(s['castka_czk'])}, "
                         f"{cz_datum(datum)} — {s.get('predmet')}",
                "podklad": _podklad_smlouvy(s, objednatel, holding, historie, retezy.get(sid), dnes),
            })
    return out


def namety_archivu(cfg: dict, dnes: date, pouzite: dict, kolik: int) -> list[dict]:
    """Starší smlouvy s doloženým usnesením — výplň pro hluché týdny."""
    if kolik <= 0:
        return []
    n = cfg["namety"]["archiv"]
    holding, historie = _holding(), _historie_protistran()
    hranice = (dnes - timedelta(days=cfg["namety"]["smlouva"]["okno_dni"])).isoformat()
    kandidati = []
    for r in (nacti("retez/retezy.json") or {}).get("retezy") or []:
        s = r.get("smlouva") or {}
        klic = f"smlouva:{s.get('id')}"
        if (r.get("jistota") != "vysoka" or klic in pouzite or not s.get("protistrana_ico")
                or (s.get("castka_czk") or 0) < n["nejmene_czk"] or (s.get("datum") or "") >= hranice
                or s.get("subjekt_ico") not in holding or s["protistrana_ico"] in holding
                or s["protistrana_ico"] == s.get("subjekt_ico")):
            continue
        kandidati.append((s.get("datum") or "", r))
    out, videne = [], set()
    for _, r in sorted(kandidati, key=lambda x: x[0], reverse=True):
        s = r["smlouva"]
        if s["id"] in videne:
            continue
        videne.add(s["id"])
        smlouva = {**s, "smer_jistota": "ze-zdroje" if s.get("smer") == "vydaj" else "neprukazne"}
        objednatel = {"nazev": s.get("subjekt"), "ico": s.get("subjekt_ico")}
        out.append({
            "klic": f"smlouva:{s['id']}", "typ": "archiv", "skore": _skore_castky(s["castka_czk"]),
            "popis": f"Archiv: {s.get('subjekt')} × {s.get('protistrana')}, {kc(s['castka_czk'])}",
            "podklad": _podklad_smlouvy(smlouva, objednatel, holding, historie, r, dnes, archiv=True),
            "zajimavost": 3,
        })
        if len(out) >= kolik:
            break
    return out


def namety_usneseni(cfg: dict, dnes: date, pouzite: dict) -> list[dict]:
    n = cfg["namety"]["usneseni"]
    od = (dnes - timedelta(days=n["okno_dni"])).isoformat()
    # Bod, který už má smlouvu v řetězu, vyjde jako zpráva o smlouvě.
    se_smlouvou = {(r["usneseni"].get("organ"), r["usneseni"].get("cislo_usneseni"))
                   for r in _retezy_podle_smlouvy().values()}
    out = []
    for f in sorted(glob.glob(str(DATA / "usneseni" / "*" / "*" / "*.json"))):
        j = json.loads(Path(f).read_text(encoding="utf-8"))
        if not (od <= (j.get("datum") or "") <= dnes.isoformat()):
            continue
        for b in j.get("body") or []:
            klic = f"usneseni:{j['organ']}:{b.get('cislo_usneseni') or b.get('cislo')}"
            if (klic in pouzite or (b.get("castka_czk") or 0) < n["nejmene_czk"]
                    or (j["organ"], b.get("cislo_usneseni")) in se_smlouvou
                    or not (b.get("text") or "").strip()):
                continue
            podklad = {
                "typ": "usneseni",
                "dnesni_datum": dnes.isoformat(),
                "zdroj": "portál usnesení města",
                "usneseni": {
                    "organ": ORGANY.get(j["organ"], j["organ"]),
                    "cislo_jednani": j.get("cj"),
                    "datum_jednani": j.get("datum"),
                    "cislo_usneseni": b.get("cislo_usneseni"),
                    "nazev_bodu": b.get("nazev"),
                    "text": b.get("text"),
                    "vysledek": b.get("vysledek"),
                    "castka_czk": b.get("castka_czk"),
                    "odkaz": b.get("url") or j.get("url"),
                },
                "temata_z_dat": b.get("tagy") or [],
                "pokyny": [
                    "Částka v poli castka_czk je vytažená z textu usnesení strojově. Použij ji jen tehdy, "
                    "když z textu usnesení jasně plyne, čeho se týká; jinak ji vynech.",
                    "Usnesení je rozhodnutí orgánu, ne hotová věc. Piš „schválila“, „rozhodlo“, ne „město udělalo“.",
                ],
            }
            out.append({
                "klic": klic, "typ": "usneseni", "skore": _skore_castky(b["castka_czk"]),
                "popis": f"Usnesení {ORGANY.get(j['organ'], j['organ'])} {b.get('cislo_usneseni')} "
                         f"z {cz_datum(j['datum'])}, {kc(b['castka_czk'])} — {b.get('nazev')}",
                "podklad": podklad,
            })
    return out


def namety_zpravodaje(cfg: dict, dnes: date, pouzite: dict) -> list[dict]:
    n = cfg["namety"]["zpravodaj"]
    cisla = nacti("zpravodaj/cisla.json") or []
    if not cisla:
        return []
    # Při zpětném běhu (--k-datu) se bere číslo, které tehdy bylo poslední.
    cisla = [x for x in cisla if (x["rok"], x["mesic"]) <= (dnes.year, dnes.month)]
    if not cisla:
        return []
    c = max(cisla, key=lambda x: x["id"])
    # Číslo starší než z minulého měsíce už není novinka; přepisovat ho by
    # znamenalo vydávat staré zprávy za čerstvé.
    if (dnes.year * 12 + dnes.month) - (c["rok"] * 12 + (c.get("mesic_do") or c["mesic"])) > 1:
        return []
    out = []
    for f in sorted(glob.glob(str(DATA / "zpravodaj" / "clanky" / c["id"] / "*.json"))):
        a = json.loads(Path(f).read_text(encoding="utf-8"))
        klic = f"zpravodaj:{a['id']}"
        text = (a.get("text") or "").strip()
        if klic in pouzite or a.get("rubrika") not in n["rubriky"] or len(text) < n["nejmene_znaku"]:
            continue
        zdroj = f"{c['nazev']}, strana {a.get('strana')}"
        out.append({
            "klic": klic, "typ": "zpravodaj", "skore": float(len(text)),
            "popis": f"Zpravodaj {c['id']} ({a.get('rubrika')}): {a.get('nadpis')} — {(a.get('perex') or text)[:200]}",
            "podklad": {
                "typ": "zpravodaj",
                "dnesni_datum": dnes.isoformat(),
                "zdroj": zdroj,
                "clanek": {
                    "nadpis": a.get("nadpis"),
                    "rubrika": a.get("rubrika"),
                    "cislo_zpravodaje": c["nazev"],
                    "strana": a.get("strana"),
                    "text": text,
                    "odkaz": a.get("pdf_odkaz") or c.get("url"),
                },
                "temata_z_dat": a.get("tagy") or [],
                "pokyny": [
                    f"Uveď, že informaci přinesl {zdroj}.",
                    "Zpravodaj vydává město; je to jeho vlastní podání. Tvrzení o plánech a termínech "
                    "uváděj jako to, co město uvádí nebo plánuje, ne jako hotovou věc.",
                ],
            },
        })
    return sorted(out, key=lambda x: -x["skore"])[: n["nejvys_z_cisla"] * 2]


# --------------------------------------------------------------------------
# Fakta a zdroje ke zprávě — z dat, ne z modelu
# --------------------------------------------------------------------------

def fakta_a_zdroje(podklad: dict, historie: dict) -> tuple[list[dict], list[dict]]:
    fakta: list[dict] = []
    zdroje: list[dict] = []
    s, u, c = podklad.get("smlouva"), podklad.get("usneseni"), podklad.get("clanek")
    if s:
        p = podklad["protistrana"]
        fakta += [
            {"popis": "Částka", "hodnota": kc(s["castka_czk"]), "url": s.get("odkaz")},
            {"popis": "Objednatel", "hodnota": podklad["objednatel"]["nazev"], "url": None},
            {"popis": "Protistrana", "hodnota": p["nazev"],
             "url": f"/penize/{p['ico']}" if p.get("ico") in historie else None},
            {"popis": "Datum smlouvy", "hodnota": cz_datum(s["datum_uzavreni"]), "url": None},
        ]
        zdroje.append({"nazev": "Registr smluv — záznam smlouvy", "url": s.get("odkaz")})
    if u:
        fakta.append({"popis": "Usnesení", "hodnota": f"{u['organ']}, č. {u.get('cislo_usneseni')} "
                      f"z {cz_datum(u.get('datum') or u.get('datum_jednani'))}", "url": u.get("odkaz")})
        if not s and u.get("castka_czk"):
            fakta.append({"popis": "Částka v usnesení", "hodnota": kc(u["castka_czk"]), "url": None})
        zdroje.append({"nazev": f"Usnesení č. {u.get('cislo_usneseni')} ({u['organ']})", "url": u.get("odkaz")})
    if c:
        fakta.append({"popis": "Zdroj", "hodnota": podklad["zdroj"], "url": c.get("odkaz")})
        zdroje.append({"nazev": podklad["zdroj"], "url": c.get("odkaz")})
    return fakta, [z for z in zdroje if z.get("url")]


# --------------------------------------------------------------------------
# 2.–5. Práce modelů
# --------------------------------------------------------------------------

def roztrid(modely: Modely, namety: list[dict], log: Log) -> None:
    """Haiku ohodnotí zajímavost. Výsledek zapíše k námětům."""
    cekajici = [n for n in namety if "zajimavost" not in n]
    for i in range(0, len(cekajici), 30):
        davka = cekajici[i:i + 30]
        zadani = "Náměty:\n" + "\n".join(
            f"- klíč {n['klic']}: {' '.join(n['popis'].split())[:400]}" for n in davka)
        vysledek = modely.zavolej("trideni", POKYN_TRIDENI, zadani, Trideni)
        podle_klice = {h.klic.strip(): h for h in vysledek.hodnoceni}
        for n in davka:
            h = podle_klice.get(n["klic"])
            # Námět, který model přeskočil, se nezahazuje ani nevynáší — zůstane uprostřed.
            n["zajimavost"] = max(1, min(5, h.zajimavost)) if h else 3
            n["duvod_trideni"] = h.duvod if h else "model námět nevrátil"
    log.info("roztříděno", nametu=len(cekajici))


def vyber(namety: list[dict], kolik: int, prah: int) -> list[dict]:
    """Nejzajímavější napřed, ale typy se střídají — aby týden nebyl jen o smlouvách."""
    podle_typu: dict[str, list[dict]] = {}
    for n in sorted(namety, key=lambda x: (-x["zajimavost"], -x["skore"])):
        if n["zajimavost"] >= prah:
            podle_typu.setdefault(n["typ"], []).append(n)
    out: list[dict] = []
    while len(out) < kolik and any(podle_typu.values()):
        for typ in ("smlouva", "usneseni", "zpravodaj", "archiv"):
            if podle_typu.get(typ) and len(out) < kolik:
                out.append(podle_typu[typ].pop(0))
    return out


def napis(modely: Modely, namet: dict, cfg: dict, log: Log) -> tuple[dict | None, dict]:
    """Psaní → strojová kontrola → korektura, s opravami. Vrací (zpráva, záznam o kontrole)."""
    podklad = namet["podklad"]
    podklad_json = json.dumps(podklad, ensure_ascii=False, indent=1)
    zaznam: dict = {"pokusu": 0, "prubeh": []}
    vyhrady: list[str] = []
    predchozi: dict | None = None

    for pokus in range(1, cfg["text"]["nejvys_pokusu"] + 2):
        zaznam["pokusu"] = pokus
        zadani = f"PODKLAD:\n{podklad_json}"
        if predchozi:
            zadani += ("\n\nTvůj předchozí text neprošel kontrolou. PŘEDCHOZÍ TEXT:\n"
                       + json.dumps(predchozi, ensure_ascii=False, indent=1)
                       + "\n\nVÝHRADY, které musíš odstranit:\n" + "\n".join(f"- {v}" for v in vyhrady)
                       + "\n\nNapiš zprávu znovu celou.")
        clanek = modely.zavolej("psani", POKYN_PSANI, zadani, Clanek).model_dump()
        predchozi = clanek

        vyhrady = zkontroluj(clanek, podklad, cfg["text"])
        if vyhrady:
            zaznam["prubeh"].append({"pokus": pokus, "kde": "stroj", "vyhrady": vyhrady})
            continue

        k = modely.zavolej(
            "korektura", POKYN_KOREKTURY,
            f"PODKLAD:\n{podklad_json}\n\nZPRÁVA:\n{json.dumps(clanek, ensure_ascii=False, indent=1)}",
            Korektura)
        if k.verdikt == "ok":
            zaznam.update({"cisla": "ok", "citace": "ok", "korektura": "ok"})
            return clanek, zaznam
        zaznam["prubeh"].append({"pokus": pokus, "kde": "korektura", "verdikt": k.verdikt, "vyhrady": k.vyhrady})
        if k.verdikt == "zamitnout":
            break
        vyhrady = k.vyhrady or ["korektor text vrátil bez upřesnění; drž se přísněji podkladu"]

    zaznam["posledni_text"] = predchozi
    log.info("zpráva neprošla", klic=namet["klic"])
    return None, zaznam


def dopln_kratce(modely: Modely, clanek: dict, podklad: dict, tagy: dict[str, str], cfg: dict) -> tuple[dict, list[str]]:
    """Verze pro Facebook a newsletter a témata.

    Když krátké verze neprojdou strojovou kontrolou nebo korekturou, vezme se
    náhrada z perexu a titulku — ty už korekturou prošly se zprávou.
    """
    zadani = ("ZPRÁVA:\n" + json.dumps(clanek, ensure_ascii=False, indent=1)
              + "\n\nČÍSELNÍK TÉMAT (identifikátor — název):\n"
              + "\n".join(f"- {k} — {v}" for k, v in tagy.items())
              + "\n\nTémata, která má zdroj v datech (nápověda): "
              + (", ".join(podklad.get("temata_z_dat") or []) or "žádná"))
    nahrada = {"facebook": clanek["perex"], "newsletter": clanek["titulek"]}
    temata: list[str] = [t for t in podklad.get("temata_z_dat") or [] if t in tagy][:3]
    try:
        for _ in range(2):
            k = modely.zavolej("kratce", POKYN_KRATCE, zadani, Kratce)
            kratce = {"facebook": k.facebook.strip(), "newsletter": k.newsletter.strip()}
            # Krátké verze nesmí nic přidat ani nad samotnou zprávu — kontrolují se
            # proti podkladu stejně jako ona.
            zkouska = {**clanek, "kratce": kratce}
            if not (not [v for v in zkontroluj(zkouska, podklad, cfg["text"]) if "slov" not in v]
                    and 0 < len(kratce["facebook"]) <= 400 and 0 < len(kratce["newsletter"]) <= 200):
                continue
            # Zkrácení umí obrátit smysl, aniž změní jediné číslo. Krátké verze jdou
            # ven samy, proto je čte korektor zvlášť; zpráva sama už prošla.
            posudek = modely.zavolej(
                "korektura", POKYN_KOREKTURY_KRATCE,
                "PODKLAD:\n" + json.dumps(podklad, ensure_ascii=False, indent=1)
                + "\n\nZPRÁVA:\n" + json.dumps(clanek, ensure_ascii=False, indent=1)
                + "\n\nKRÁTKÉ VERZE:\n" + json.dumps(kratce, ensure_ascii=False, indent=1),
                Korektura)
            if posudek.verdikt == "ok":
                return kratce, ([t for t in k.temata if t in tagy][:3] or temata or ["ruzne"])
    except ModelSelhal:
        pass
    return nahrada, (temata or ["ruzne"])


# --------------------------------------------------------------------------
# Fronta
# --------------------------------------------------------------------------

def nacti_clanky() -> list[dict]:
    return [json.loads(Path(f).read_text(encoding="utf-8"))
            for f in sorted(glob.glob(str(DATA / "zpravy" / "clanky" / "*.json")))]


def vydane_id() -> set[str]:
    return {v["id"] for v in (nacti("zpravy/vydano.json") or {}).get("vydano") or []}


def volny_den(obsazeno: dict[str, int], od: date, denne: int) -> str:
    d = od
    while obsazeno.get(d.isoformat(), 0) >= denne:
        d += timedelta(days=1)
    obsazeno[d.isoformat()] = obsazeno.get(d.isoformat(), 0) + 1
    return d.isoformat()


def uloz_index(pouzite: dict) -> None:
    vydane = vydane_id()
    clanky = nacti_clanky()
    uloz("zpravy/index.json", {
        "generovano": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "popis": "Fronta zpráv psaných modelem. `pouzite` drží, který zdrojový záznam už byl zpracován, "
                 "aby o téže smlouvě nevyšla zpráva dvakrát.",
        "fronta": [{"id": c["id"], "zverejnit": c["zverejnit"], "typ": c["typ"], "titulek": c["titulek"]}
                   for c in sorted(clanky, key=lambda x: x["zverejnit"]) if c["id"] not in vydane],
        "vydanych": len([c for c in clanky if c["id"] in vydane]),
        "pouzite": dict(sorted(pouzite.items())),
    })


def zarad(namet: dict, clanek: dict, kratce: dict, temata: list[str], modely: dict, kontrola: dict,
          obsazeno: dict[str, int], existujici: set[str], historie: dict, dnes: date, denne: int,
          od: date | None = None) -> str:
    """Uloží hotovou zprávu do fronty na nejbližší volný den. Vrací její id."""
    zverejnit = volny_den(obsazeno, od or dnes + timedelta(days=1), denne)
    zid = zaklad = f"{zverejnit[:7]}-{slug(clanek['titulek'], 60).rstrip('-')}"
    i = 2
    while zid in existujici:
        zid, i = f"{zaklad}-{i}", i + 1
    existujici.add(zid)
    fakta, zdroje = fakta_a_zdroje(namet["podklad"], historie)
    uloz(f"zpravy/clanky/{zid}.json", {
        "id": zid,
        "typ": namet["typ"],
        "klic_zdroje": namet["klic"],
        "titulek": clanek["titulek"].strip(),
        "perex": clanek["perex"].strip(),
        "odstavce": clanek["odstavce"],
        "fakta": fakta,
        "zdroje": zdroje,
        "temata": temata,
        "zverejnit": zverejnit,
        "vytvoreno": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "kratce": kratce,
        "modely": modely,
        "kontrola": kontrola,
        "zajimavost": namet.get("zajimavost"),
        "podklad": namet["podklad"],
    })
    return zid


def _stav_fronty(cfg: dict) -> tuple[list[dict], int]:
    """Zprávy čekající na vydání a počet volných míst ve frontě."""
    v = cfg["vydavani"]
    vydane = vydane_id()
    cekajici = [c for c in nacti_clanky() if c["id"] not in vydane]
    return cekajici, max(0, v["horizont_dni"] * v["denne"] - len(cekajici))


def _vsechny_namety(cfg: dict, dnes: date, pouzite: dict, archiv: int) -> list[dict]:
    return (namety_smluv(cfg, dnes, pouzite) + namety_usneseni(cfg, dnes, pouzite)
            + namety_zpravodaje(cfg, dnes, pouzite) + namety_archivu(cfg, dnes, pouzite, archiv))


def vypis_podklady(kolik: int, k_datu: date | None = None) -> int:
    """Náměty s podklady jako JSON — pro pisatele, který nevolá API (naplánovaná úloha).

    Typy se střídají stejně jako v běžném běhu; pořadí uvnitř typu určuje skóre z dat.
    """
    cfg = nacti_config("zpravy.json")
    dnes = k_datu or dnes_v_praze()
    pouzite = dict((nacti("zpravy/index.json") or {}).get("pouzite") or {})
    cekajici, volno = _stav_fronty(cfg)
    namety = _vsechny_namety(cfg, dnes, pouzite, kolik)
    for n in namety:
        n["zajimavost"] = 3
    vybrane = vyber(namety, kolik, 0)
    tagy = {t["id"]: t.get("nazev") or t["id"] for t in nacti_config("tagy.json")["tagy"]}
    print(json.dumps({
        "dnes": dnes.isoformat(),
        "ve_fronte": [{"id": c["id"], "zverejnit": c["zverejnit"], "titulek": c["titulek"]}
                      for c in sorted(cekajici, key=lambda c: c["zverejnit"])],
        "volnych_mist": volno,
        "limity_textu": cfg["text"],
        "temata": tagy,
        "namety": [{"klic": n["klic"], "typ": n["typ"], "popis": " ".join(n["popis"].split()),
                    "podklad": n["podklad"]} for n in vybrane],
    }, ensure_ascii=False, indent=1))
    return 0


def _zapis_zpetne_vydani(zid: str, den: str) -> None:
    """Zpětně vydaná zpráva jde rovnou mezi vydané, s datem svého dne.

    Na Facebook se neposílá: příspěvek o tři měsíce staré smlouvě by vypadal jako novinka.
    """
    v = nacti("zpravy/vydano.json") or {"generovano": None, "vydano": [], "souhrny": []}
    v["vydano"].append({"id": zid, "vydano": f"{den}T06:00:00+00:00",
                        "kanaly": {"web": {"stav": "ok"},
                                   "facebook": {"stav": "preskoceno", "duvod": "zpětné vydání"}}})
    v["vydano"].sort(key=lambda x: (x["vydano"], x["id"]))
    v["generovano"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    uloz("zpravy/vydano.json", v)


def prijmi(soubor: str, k_datu: date | None = None, jen_overit: bool = False) -> int:
    """Zařadí zprávu napsanou mimo API. Strojová kontrola je stejná jako u běžného běhu.

    S `k_datu` jde o zpětný běh: náměty se berou tak, jak vypadaly ten den, zpráva
    dostane nejbližší volný den od něj a je-li ten den už za námi, zapíše se rovnou
    mezi vydané. Strop fronty se na zpětný běh nevztahuje.

    Soubor: {"klic", "titulek", "perex", "odstavce": [{"mezititulek", "text"}],
             "kratce": {"facebook", "newsletter"}, "temata": [...]}.
    Korekturu smyslu tady kód udělat neumí — odpovídá za ni ten, kdo zprávu předkládá,
    a do zprávy se zapíše, že ji psala a četla naplánovaná úloha.
    """
    cfg = nacti_config("zpravy.json")
    skutecne_dnes = dnes_v_praze()
    dnes = k_datu or skutecne_dnes
    index = nacti("zpravy/index.json") or {}
    pouzite: dict[str, str] = dict(index.get("pouzite") or {})
    data = json.loads(Path(soubor).read_text(encoding="utf-8"))
    cekajici, volno = _stav_fronty(cfg)
    tagy = platne_tagy()

    vyhrady: list[str] = []
    namet = next((n for n in _vsechny_namety(cfg, dnes, pouzite, 50) if n["klic"] == data.get("klic")), None)
    if namet is None:
        vyhrady.append(f"námět {data.get('klic')!r} není mezi volnými náměty (už použitý, nebo neexistuje)")
    if volno == 0 and not k_datu:
        vyhrady.append("fronta je plná")
    try:
        clanek = Clanek.model_validate({k: data.get(k) for k in ("titulek", "perex", "odstavce")}).model_dump()
        kratce = Kratce.model_validate({**(data.get("kratce") or {}), "temata": data.get("temata") or []})
    except ValueError as e:
        print(f"Soubor nemá správný tvar: {e}", file=sys.stderr)
        return 1
    temata = [t for t in kratce.temata if t in tagy][:3]
    if not temata or len(temata) != len(kratce.temata[:3]):
        vyhrady.append("témata chybí nebo nejsou z číselníku config/tagy.json")
    kr = {"facebook": kratce.facebook.strip(), "newsletter": kratce.newsletter.strip()}
    if not (0 < len(kr["facebook"]) <= 400 and 0 < len(kr["newsletter"]) <= 200):
        vyhrady.append("krátké verze: Facebook nejvýš 400 znaků, newsletter nejvýš 200, žádná prázdná")
    if namet is not None:
        vyhrady += zkontroluj({**clanek, "kratce": kr}, namet["podklad"], cfg["text"])
    if vyhrady:
        print("Zpráva nebyla přijata:", file=sys.stderr)
        for x in vyhrady:
            print(f"  - {x}", file=sys.stderr)
        return 1
    if jen_overit:
        print("Zpráva kontrolou prošla; nic se neuložilo.")
        return 0

    obsazeno: dict[str, int] = {}
    vsechny = nacti_clanky()
    for c in (vsechny if k_datu else cekajici):
        obsazeno[c["zverejnit"]] = obsazeno.get(c["zverejnit"], 0) + 1
    zid = zarad(namet, clanek, kr, temata,
                {c: "naplanovana-uloha" for c in ("psani", "korektura", "kratce")},
                {"cisla": "ok", "citace": "ok", "korektura": "ok", "pokusu": 1},
                obsazeno, {c["id"] for c in vsechny}, _historie_protistran(), dnes,
                cfg["vydavani"]["denne"], od=k_datu)
    den = next(c["zverejnit"] for c in nacti_clanky() if c["id"] == zid)
    if k_datu and den < skutecne_dnes.isoformat():
        _zapis_zpetne_vydani(zid, den)
    pouzite[namet["klic"]] = zid
    uloz_index(pouzite)
    print(f"Přijato: {zid} ({den})")
    return 0


def odloz(klic: str, duvod: str) -> int:
    """Označí námět jako nepoužitelný, aby se nenabízel znovu."""
    pouzite = dict((nacti("zpravy/index.json") or {}).get("pouzite") or {})
    pouzite[klic] = "zamitnuto" if duvod == "zamitnuto" else "nezajimave"
    uloz_index(pouzite)
    print(f"Odloženo: {klic} ({pouzite[klic]})")
    return 0


# --------------------------------------------------------------------------

def main() -> int:
    p = argparse.ArgumentParser(description="Zprávy psané modelem z dat")
    p.add_argument("--nasucho", action="store_true", help="jen vypsat náměty, model nevolat, nic neukládat")
    p.add_argument("--podklady", type=int, metavar="N", help="vypsat N námětů s podklady jako JSON; model se nevolá")
    p.add_argument("--prijmout", metavar="SOUBOR", help="ověřit a zařadit zprávu napsanou mimo API")
    p.add_argument("--odlozit", nargs=2, metavar=("KLIC", "DUVOD"),
                   help="námět už nenabízet; důvod je „nezajimave“ nebo „zamitnuto“")
    p.add_argument("--k-datu", metavar="RRRR-MM-DD", type=date.fromisoformat,
                   help="zpětný běh: s --podklady a --prijmout se počítá, jako by byl tento den")
    p.add_argument("--overit", action="store_true", help="s --prijmout: jen zkontrolovat, nic neuložit")
    args = p.parse_args()
    if args.podklady:
        return vypis_podklady(args.podklady, args.k_datu)
    if args.prijmout:
        return prijmi(args.prijmout, args.k_datu, args.overit)
    if args.odlozit:
        return odloz(*args.odlozit)

    log = Log("zpravy")
    cfg = nacti_config("zpravy.json")
    dnes = dnes_v_praze()
    index = nacti("zpravy/index.json") or {}
    pouzite: dict[str, str] = dict(index.get("pouzite") or {})

    # Kolik se vejde: fronta má strop, který zároveň hlídá útratu za model.
    v = cfg["vydavani"]
    vydane = vydane_id()
    cekajici = [c for c in nacti_clanky() if c["id"] not in vydane]
    volno = max(0, v["horizont_dni"] * v["denne"] - len(cekajici))
    kolik = min(v["nejvys_novych_za_beh"], volno)

    namety = (namety_smluv(cfg, dnes, pouzite) + namety_usneseni(cfg, dnes, pouzite)
              + namety_zpravodaje(cfg, dnes, pouzite))
    log.info("náměty z dat", celkem=len(namety), ve_fronte=len(cekajici), volnych_mist=volno)

    if args.nasucho:
        for n in sorted(namety, key=lambda x: (x["typ"], -x["skore"])):
            print(f"    {n['klic']:<34} {n['popis'][:150]}")
        for n in namety_archivu(cfg, dnes, pouzite, 3):
            print(f"    {n['klic']:<34} {n['popis'][:150]}")
        return 0
    if kolik == 0:
        log.info("fronta je plná, nové zprávy se nepíšou")
        log.uzavri()
        return 0

    modely = Modely(cfg["modely"])
    modely.over_klic()  # bez klíče se krok vědomě přeskočí dřív, než cokoliv zapíše
    tagy = {t["id"]: t.get("nazev") or t["id"] for t in nacti_config("tagy.json")["tagy"]}
    assert set(tagy) == platne_tagy()
    historie = _historie_protistran()

    if namety:
        roztrid(modely, namety, log)
        for n in namety:
            if n["zajimavost"] < cfg["namety"]["nejmene_zajimavost"]:
                pouzite[n["klic"]] = "nezajimave"
    vybrane = vyber(namety, kolik, cfg["namety"]["nejmene_zajimavost"])
    # Hluchý týden doplní archiv, ale jen do počtu, který udrží denní rytmus.
    chybi = min(kolik, v["nejmene_za_beh"]) - len(vybrane) - len(cekajici)
    vybrane += namety_archivu(cfg, dnes, pouzite, chybi)
    log.info("vybráno k napsání", pocet=len(vybrane))

    obsazeno: dict[str, int] = {}
    for c in cekajici:
        obsazeno[c["zverejnit"]] = obsazeno.get(c["zverejnit"], 0) + 1
    existujici = {c["id"] for c in nacti_clanky()}
    napsano = zamitnuto = selhalo = 0

    for namet in vybrane:
        try:
            clanek, zaznam = napis(modely, namet, cfg, log)
            if clanek is None:
                pouzite[namet["klic"]] = "zamitnuto"
                uloz(f"zpravy/zamitnute/{slug(namet['klic'])}.json",
                     {"klic": namet["klic"], "datum": dnes.isoformat(), "kontrola": zaznam,
                      "podklad": namet["podklad"]})
                zamitnuto += 1
                continue
            kratce, temata = dopln_kratce(modely, clanek, namet["podklad"], tagy, cfg)
        except ModelSelhal as e:
            # Jedna zpráva, která se nenapsala, neshazuje ostatní. Námět zůstává
            # nepoužitý a zkusí se příští týden.
            log.info(f"model selhal: {e}", klic=namet["klic"])
            selhalo += 1
            continue

        zid = zarad(namet, clanek, kratce, temata,
                    {c: modely.model(c) for c in ("trideni", "psani", "korektura", "kratce")},
                    {k: zaznam[k] for k in ("cisla", "citace", "korektura", "pokusu")},
                    obsazeno, existujici, historie, dnes, v["denne"])
        pouzite[namet["klic"]] = zid
        uloz_index(pouzite)  # průběžně: pád uprostřed běhu nezahodí zaplacenou práci
        napsano += 1
        log.pricti()

    uloz_index(pouzite)
    log.info("hotovo", napsano=napsano, zamitnuto=zamitnuto, selhalo=selhalo, spotreba=modely.spotreba)
    if vybrane and selhalo == len(vybrane):
        log.chyba("model selhal u všech vybraných námětů — nevznikla žádná zpráva")
    vysledek = log.uzavri()
    return 0 if vysledek["uspech"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
