"""Kontrola dat před publikací.

Pojistka mezi týdenním během a nasazením webu. Když neprojde, web se
nemá publikovat — lepší je nechat venku minulé číslo než vydat nové
s tichou lží.

Každá kontrola tu je proto, že odpovídající chyba **se v tomhle projektu
opravdu stala**. Nejsou to hypotetické stavy, ale seznam už jednou
zaplacených omylů:

  * částky slepené s letopočtem — rozpočet vycházel na 2 020 700 000 Kč
  * částky rozdělené na tisícinásobek — 397 mil. se zobrazovalo jako 938 tis.
  * účetní kódy spolknuté do částky — 190 tis. vyšlo jako 209 mil.
  * neznámý údaj uložený jako `false` — 6 521 smluv tvrdilo „ověřeno,
    že vazba na politiky není", ačkoliv to zdroj vůbec nevyplňuje
  * sběrač četl archiv místo živé stránky — úřední deska stála 15 měsíců
    a sekce vypadala, že se ve městě nic neděje
  * lidé s tisíci hlasy bez profilu — data na sebe nesedla

Spuštění:
    python3 kontrola.py            # projde, nebo vypíše, co je špatně
    python3 kontrola.py --tvrde    # varování se počítají jako chyby
"""
from __future__ import annotations

import argparse
import glob
import hashlib
import json
import re
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from lib.core import DATA, nacti  # noqa: E402

# Rozpočet celého města je ve stovkách milionů. Jediný bod usnesení nad
# miliardu v třináctitisícovém městě znamenal vždycky špatně přečtené číslo.
STROP_CASTKY = 1_000_000_000

# Jak dlouho smí být zdroj bez pohybu, než to začne být podezřelé.
# Odpovídá tomu, jak často se který zdroj reálně mění.
STARI_DNI = {
    "usneseni": 75,        # rada zasedá po ~2 týdnech, zastupitelstvo po ~2 měsících
    "uredni-deska": 21,    # deska se mění téměř denně
    "media": 45,
}

# Portál zveřejní usnesení hned, jmenovité hlasování k nim až později (stránka
# do té doby píše „Výsledky hlasování se zpracovávají“). Rada zasedá po ~2
# týdnech, takže jedno jednání bez hlasování je běžný stav; tři týdny už ne.
# Starší než půl roku je trvalá díra zdroje (2012, 2018…) a nehlásí se —
# stejné okno má scrapers.usneseni.DOHLEDAT_VYSLEDKY_DNI.
HLASOVANI_ZPOZDENI_DNI = 21
HLASOVANI_OKNO_DNI = 180


class Vysledek:
    def __init__(self) -> None:
        self.chyby: list[str] = []
        self.varovani: list[str] = []
        self.ok: list[str] = []

    def chyba(self, text: str) -> None:
        self.chyby.append(text)

    def varuj(self, text: str) -> None:
        self.varovani.append(text)

    def projde(self, text: str) -> None:
        self.ok.append(text)


def _body_usneseni():
    for f in glob.glob(str(DATA / "usneseni" / "*" / "*" / "*.json")):
        try:
            d = json.loads(Path(f).read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            continue
        for b in d.get("body", []):
            yield d, b


# --------------------------------------------------------------------------

def kontrola_castek(v: Vysledek) -> None:
    """Nesmyslné částky v usneseních."""
    velke = [(d["datum"], b.get("nazev"), b["castka_czk"])
             for d, b in _body_usneseni()
             if b.get("castka_czk") and b["castka_czk"] > STROP_CASTKY]
    if velke:
        v.chyba(f"{len(velke)} bodů usnesení má částku nad miliardu — "
                f"skoro jistě špatně vyparsované číslo. Např. "
                f"{velke[0][0]}: {velke[0][2]:,.0f} Kč u „{(velke[0][1] or '')[:50]}“")
    else:
        v.projde("žádná částka v usneseních nepřesahuje miliardu")

    # Rozpočet města je dobrý kontrolní bod, ale jen tam, kde je jeho výše
    # v textu opravdu napsaná. Od roku 2023 zastupitelstvo schvaluje
    # rozpočet „dle přílohy k usnesení“ a v textu pak zůstane jen Fond
    # z pobytu — částka je správně vyparsovaná, jen to není rozpočet.
    # Kontrolujeme proto výhradně usnesení, která celkovou výši uvádějí.
    rozpocty = [(d["datum"], b["castka_czk"]) for d, b in _body_usneseni()
                if "Rozpočet města" in (b.get("nazev") or "")
                and b.get("castka_czk")
                and ("celkové příjmy" in (b.get("text") or "")
                     or "celkové výdaje" in (b.get("text") or ""))]
    mimo = [r for r in rozpocty if not (1e8 <= r[1] <= 1e9)]
    if mimo:
        v.chyba(f"{len(mimo)} rozpočtů města je mimo očekávaný řád stovek milionů "
                f"(např. {mimo[0][0]}: {mimo[0][1]:,.0f} Kč) — "
                f"nejspíš rozpadlý převod jednotek „tis. Kč“")
    elif rozpocty:
        v.projde(f"{len(rozpocty)} rozpočtů s uvedenou výší je v řádu stovek milionů")

    # Ta příloha je ale sama o sobě zpráva pro web: u těch let se u bodu
    # „Rozpočet města“ zobrazí částka Fondu z pobytu, ne rozpočet. Číslo
    # je pravdivé, čtenář si ho ale spojí s nadpisem a bude uveden v omyl.
    v_priloze = [d["datum"] for d, b in _body_usneseni()
                 if "Rozpočet města" in (b.get("nazev") or "")
                 and b.get("castka_czk")
                 and "dle přílohy" in (b.get("text") or "")]
    if v_priloze:
        v.varuj(f"{len(v_priloze)} usnesení o rozpočtu má výši jen v příloze "
                f"({', '.join(sorted(v_priloze)[-3:])}). Částka u bodu je správná, "
                f"ale NENÍ to rozpočet — web ji u těchto bodů nemá vydávat za jeho výši")


def kontrola_falesnych_nul(v: Vysledek) -> None:
    """Neznámý údaj se nesmí tvářit jako zjištěná nula."""
    falesne = 0
    for f in glob.glob(str(DATA / "penize" / "smlouvy" / "*.json")):
        try:
            d = json.loads(Path(f).read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            continue
        falesne += sum(1 for s in d.get("smlouvy", [])
                       if s.get("vazba_na_politiky") is False)
    if falesne:
        v.chyba(f"{falesne} smluv má „vazba_na_politiky: false“. Hlídač to pole "
                f"přes API nevyplňuje, takže to není ověřená nula, ale neznámo — "
                f"patří tam null")
    else:
        v.projde("neznámé údaje se neukládají jako nula")


def kontrola_stari(v: Vysledek) -> None:
    """Zdroj, který se dávno nehnul, znamená rozbitý sběrač."""
    dnes = date.today()

    def stari(nejnovejsi: str | None) -> int | None:
        if not nejnovejsi:
            return None
        try:
            return (dnes - date.fromisoformat(nejnovejsi[:10])).days
        except ValueError:
            return None

    # usnesení
    data_jednani = [d.get("datum") for d, _ in _body_usneseni() if d.get("datum")]
    if data_jednani:
        dni = stari(max(data_jednani))
        if dni is not None and dni > STARI_DNI["usneseni"]:
            v.varuj(f"poslední jednání je staré {dni} dní — ověř, jestli sběrač usnesení běží")
        else:
            v.projde(f"usnesení jsou čerstvá (poslední jednání před {dni} dny)")

    # úřední deska
    deska = nacti("mesto/uredni-deska.json")
    if deska is None:
        v.chyba("chybí data úřední desky")
    else:
        polozky = deska if isinstance(deska, list) else deska.get("polozky", [])
        nej = max((p.get("vyveseno_od") or "" for p in polozky), default="")
        dni = stari(nej)
        if dni is None:
            v.chyba("úřední deska nemá použitelná data vyvěšení")
        elif dni > STARI_DNI["uredni-deska"]:
            v.chyba(f"úřední deska se {dni} dní nehnula (poslední {nej}). "
                    f"Pozor: živá deska je /urad/uredni-deska/, archiv složek "
                    f"/urad/uredni-deska-archiv/ končí rokem 2025")
        else:
            v.projde(f"úřední deska je aktuální (poslední záznam {nej})")


def kontrola_hlasovani_za_usnesenimi(v: Vysledek) -> None:
    """Jednání, které má usnesení, ale ani po třech týdnech hlasování.

    Sběrač hlasování v takovém případě hlásí úspěch se stejným počtem jako
    minule — nic nespadne, jen na webu u posledních jednání chybí, kdo jak
    hlasoval. Bez téhle kontroly si toho nikdo nevšimne (rada 13. a 27. 10.
    2026 byla bez hlasování ještě v polovině listopadu).
    """
    dnes = date.today()
    for organ in ("rada", "zastupitelstvo"):
        cekaji: list[tuple[int, str, int]] = []   # (dní, datum, č. j.)
        for cesta in sorted(glob.glob(str(DATA / "usneseni" / organ / "*" / "*.json"))):
            zaznam = json.loads(Path(cesta).read_text(encoding="utf-8"))
            try:
                dni = (dnes - date.fromisoformat(str(zaznam.get("datum"))[:10])).days
            except ValueError:
                continue
            if dni > HLASOVANI_OKNO_DNI or not zaznam.get("body"):
                continue
            hlas = DATA / "hlasovani" / organ / Path(cesta).parent.name / Path(cesta).name
            if not hlas.exists():
                cekaji.append((dni, str(zaznam["datum"])[:10], zaznam.get("cj")))
        pozde = sorted(c for c in cekaji if c[0] > HLASOVANI_ZPOZDENI_DNI)
        if pozde:
            vypis = ", ".join(f"č. j. {cj} ({datum}, {dni} dní)" for dni, datum, cj in reversed(pozde))
            v.varuj(f"{organ}: {len(pozde)} jednání má usnesení, ale chybí k nim hlasování: {vypis}. "
                    f"Ověř na usneseni.muml.cz, jestli portál hlasování už zveřejnil "
                    f"(stránka usnesení jinak píše „Výsledky hlasování se zpracovávají“)")
        elif cekaji:
            v.projde(f"{organ}: {len(cekaji)} čerstvé jednání zatím bez hlasování (do {HLASOVANI_ZPOZDENI_DNI} dní běžné)")
        else:
            v.projde(f"{organ}: hlasování je u všech jednání za posledních {HLASOVANI_OKNO_DNI} dní")


def kontrola_provazani(v: Vysledek) -> None:
    """Odkazy mezi datovými sadami musí sedět."""
    osoby = {o["id"] for o in (nacti("lide/osobnosti.json") or [])}
    if not osoby:
        v.chyba("chybí databáze osobností")
        return

    hlasujici: dict[str, int] = {}
    for f in glob.glob(str(DATA / "hlasovani" / "*" / "*" / "*.json")):
        try:
            d = json.loads(Path(f).read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            continue
        for h in d.get("hlasovani", []):
            for j in h.get("jmenovite") or []:
                hlasujici[j["osoba_id"]] = hlasujici.get(j["osoba_id"], 0) + 1

    chybi = {k: n for k, n in hlasujici.items() if k not in osoby}
    if chybi:
        nej = sorted(chybi.items(), key=lambda x: -x[1])[:3]
        v.varuj(f"{len(chybi)} z {len(hlasujici)} hlasujících nemá profil "
                f"(např. {', '.join(f'{k} — {n} hlasů' for k, n in nej)}) — "
                f"web jim nepostaví stránku")
    else:
        v.projde(f"všech {len(hlasujici)} hlasujících má profil")


def kontrola_tagu(v: Vysledek) -> None:
    """Tagy se vybírají z číselníku, nikdy nevymýšlejí."""
    platne = {t["id"] for t in (nacti("../config/tagy.json") or json.loads(
        (Path(__file__).parent / "config" / "tagy.json").read_text(encoding="utf-8")))["tagy"]} \
        if False else {t["id"] for t in json.loads(
            (Path(__file__).parent / "config" / "tagy.json").read_text(encoding="utf-8"))["tagy"]}

    cizi: set[str] = set()
    for _, b in _body_usneseni():
        cizi |= {t for t in (b.get("tagy") or []) if t not in platne}
    if cizi:
        v.chyba(f"v usneseních je {len(cizi)} tagů mimo číselník: {sorted(cizi)[:5]} — "
                f"filtrování podle témat tím přestane fungovat")
    else:
        v.projde("všechny tagy jsou z číselníku")


def kontrola_vydani(v: Vysledek) -> None:
    """Vydání musí existovat a přiznat, co v něm chybí."""
    index = nacti("vydani/index.json")
    if not index:
        v.chyba("chybí index vydání — týdenní číslo nevzniklo")
        return

    posledni = nacti(f"vydani/{index[0]['id']}.json")
    if not posledni:
        v.chyba("poslední vydání se nepodařilo načíst")
        return

    problem = [s for s in posledni["sekce"] if s["stav"] in ("chybi", "zastarale")]
    if problem:
        v.varuj(f"poslední vydání má {len(problem)} sekcí bez dat: "
                f"{', '.join(s['nadpis'] for s in problem)}. "
                f"Vydání to přiznává, ale zkontroluj, jestli je to záměr")
    else:
        v.projde(f"poslední vydání ({posledni['id']}) má všechny sekce s daty")


def kontrola_souradnic(v: Vysledek) -> None:
    """Body musí padnout do Mariánských Lázní, ne do Prahy nebo do moře."""
    soubory = glob.glob(str(DATA / "opendata" / "**" / "*.geojson"), recursive=True)
    if not soubory:
        return
    mimo = 0
    celkem = 0
    for f in soubory:
        try:
            d = json.loads(Path(f).read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            continue
        for prvek in d.get("features", []):
            g = prvek.get("geometry") or {}
            if g.get("type") != "Point":
                continue
            lon, lat = g["coordinates"][:2]
            celkem += 1
            if not (12.4 < lon < 13.0 and 49.8 < lat < 50.2):
                mimo += 1
    if mimo:
        v.chyba(f"{mimo} z {celkem} bodů leží mimo okolí Mariánských Lázní — "
                f"nejspíš rozbitý převod souřadnic")
    elif celkem:
        v.projde(f"všech {celkem} bodů padlo do okolí Mariánských Lázní")


def kontrola_znaku(v: Vysledek) -> None:
    """Znak sekce nesmí kreslit konstantu a vydávat ji za vývoj.

    Stalo se: znak hlasování ukazoval „podíl schválených návrhů" — jenže
    zdroj zveřejňuje jen schválená hlasování, takže podíl byl vždy 100 %.
    Mřížka vyšla ve všech letech stejně sytá a budila dojem, že se něco
    měří. Kontrola hlídá, že každý znak má v datech aspoň dvě různé
    hodnoty; jinak není co kreslit a patří tam číslo, ne graf.
    """
    cesta = DATA / "znaky" / "sekce.json"
    if not cesta.exists():
        v.varuj("znaky sekcí zatím nejsou spočítané "
                   "(pipeline/znaky_sekci.py) — rozcestník bude bez obrázků")
        return
    try:
        znaky = (json.loads(cesta.read_text(encoding="utf-8")) or {}).get("znaky") or {}
    except (json.JSONDecodeError, OSError) as e:
        v.chyba(f"data/znaky/sekce.json nejde přečíst: {e}")
        return

    ploche: list[str] = []
    for klic, z in znaky.items():
        if z.get("stav") != "ok":
            continue
        hodnoty = [h for h in (z.get("hodnoty") or []) if h is not None]
        hodnoty += [b.get("v") for b in (z.get("bunky") or []) if b.get("v") is not None]
        hodnoty += [b.get("v") for b in (z.get("policka") or []) if b.get("v") is not None]
        # Tvary bez číselné řady (mapa, řetěz, síť, úseky, tečky) se neměří —
        # jejich obsahem není vývoj v čase.
        if len(hodnoty) >= 3 and len(set(hodnoty)) == 1:
            ploche.append(klic)

    if ploche:
        v.chyba("znak kreslí ve všech bodech stejnou hodnotu, takže tvrdí vývoj, "
                f"který v datech není: {', '.join(sorted(ploche))}")
    else:
        v.projde(f"znaky sekcí ({len(znaky)}) nekreslí konstantu")


def kontrola_retezu_komisi(v: Vysledek) -> None:
    """Doložené projednání a odhad se nesmí slít do jedné hromady.

    Stalo se by se snadno: obojí je „spojení komise s radou“ a obojí jde
    do stejného souboru. Jenže projednání je citace ze zdroje („bere na
    vědomí zápis Komise kultury ze dne 13. 03. 2023“), kdežto odhad drží
    jen shoda slov. Kontrola hlídá, že si nezaměnily pole ani jistotu a
    že žádné spojení nemíří zpátky v čase — rada nemůže rozhodnout dřív,
    než komise doporučila.
    """
    cesta = DATA / "retez" / "komise_rada.json"
    if not cesta.exists():
        v.varuj("řetěz komise → rada zatím není spočítaný "
                   "(pipeline/retez_komise.py) — sekce komisí bude bez návaznosti")
        return
    try:
        d = json.loads(cesta.read_text(encoding="utf-8")) or {}
    except (json.JSONDecodeError, OSError) as e:
        v.chyba(f"data/retez/komise_rada.json nejde přečíst: {e}")
        return

    projednani = d.get("projednani") or []
    retezy = d.get("retezy") or []
    if not projednani:
        v.chyba("řetěz komise → rada nemá ani jedno doložené projednání zápisu; "
                "usnesení rady je citují pravidelně, takže je párování rozbité")
        return

    spatna_jistota = [p["id"] for p in projednani if p.get("jistota") != "dolozeno"]
    spatna_jistota += [r["id"] for r in retezy
                       if r.get("jistota") not in {"vysoka", "stredni", "nizka"}]
    if spatna_jistota:
        v.chyba("spojení komise → rada má jistotu mimo číselník: "
                + ", ".join(spatna_jistota[:5]))
        return

    zpetne = [z["id"] for z in projednani + retezy if (z.get("odstup_dni") or 0) < 0]
    if zpetne:
        v.chyba("rada rozhodla dřív, než komise jednala, u spojení: "
                + ", ".join(zpetne[:5]))
        return

    bez_slova = [r["id"] for r in retezy if not r.get("spolecna_slova")]
    if bez_slova:
        v.chyba("odhadnuté spojení bez jediného společného rozlišujícího slova: "
                + ", ".join(bez_slova[:5]))
        return

    # Vzorek zastarává: když se párování změní, posouzené dvojice zmizí
    # a měřená přesnost přestane platit pro to, co web ukazuje.
    o = d.get("overeni") or {}
    if o.get("stav") == "ok":
        zastaralych, posouzeno = o.get("zastaralych_ve_vzorku", 0), o.get("posouzeno", 0)
        if posouzeno and zastaralych > posouzeno * 0.2:
            v.varuj(
                f"ručně posouzený vzorek zastaral — {zastaralych} z "
                f"{zastaralych + posouzeno} dvojic už párování nevrací. Měřená "
                "přesnost platí pro jinou verzi; posuď vzorek znovu "
                "(config/vzorek_retez_komise.json)."
            )
        elif not posouzeno:
            v.varuj("ručně posouzený vzorek nesedí na žádné dnešní spojení — "
                    "přesnost odhadu se neměří")

    v.projde(f"řetěz komise → rada: {len(projednani)} doložených projednání, "
             f"{len(retezy)} odhadů, žádný nemíří zpátky v čase")


# Rozpočet vykreslených uzlů na jednu stránku. Web se čte na telefonu
# a prohlížeč musí každý uzel postavit dřív, než se něco ukáže.
#
# Čísla nejsou vycucaná: stránka /hlasovani měla 250 289 uzlů a NENAČETLA
# SE. Strop je pětinásobná rezerva pod tou hranicí, práh varování sedí
# kousek nad dnešním maximem (/retez, ~30 tisíc), aby bylo vidět, která
# stránka se k rozpočtu blíží.
STROP_UZLU = 45_000
VAROVANI_UZLU = 25_000

# Komprese tenhle problém schová: 3 MB HTML se pošle jako 200 kB, ale
# uzlů je pořád 250 tisíc. Velikost na drátě proto NENÍ měřítko.
_OTEVIRACI_TAG = re.compile(r"<[a-zA-Z]")


def kontrola_dodatku(v: Vysledek) -> None:
    """Dodatky ke smlouvám se nesmí sčítat s původní smlouvou.

    Dodatek se v registru zveřejňuje jako samostatný záznam a uvádí novou
    CELKOVOU cenu, ne přírůstek. Prostý součet proto objem nadhodnocuje —
    u rekonstrukce Palackého ulice trojnásobně, u dotace ZSO 2024 taky.
    Kontrola hlídá dvě věci: že je spojení vůbec spočítané, a že se
    nesloučené dodatky nezametly pod koberec.
    """
    cesta = DATA / "penize" / "dodatky.json"
    if not cesta.exists():
        v.varuj("dodatky ke smlouvám nejsou spojené (pipeline/dodatky.py) — "
                "součty za protistrany budou nadhodnocené o dodatky")
        return
    try:
        d = json.loads(cesta.read_text(encoding="utf-8")) or {}
    except (json.JSONDecodeError, OSError) as e:
        v.chyba(f"data/penize/dodatky.json nejde přečíst: {e}")
        return

    # ČERSTVOST JE TVRDÁ PODMÍNKA. Sklizeň přepisuje soubory smluv celé;
    # kdyby po ní spojení dodatků nezběhlo, publikovaly by se nové smlouvy
    # se starými řetězy — a přesně kvůli tomu tenhle modul existuje.
    # Otisk se počítá z ID smluv, ne z časů souborů (git mtime nezachovává).
    from pipeline.dodatky import nacti_smlouvy, otisk_vstupu
    vstup = d.get("vstup") or {}
    ted = otisk_vstupu(nacti_smlouvy())
    if not vstup:
        v.varuj("dodatky.json nenese otisk vstupu (starý formát) — spustit "
                "pipeline/dodatky.py znovu, ať se dá hlídat čerstvost")
    elif vstup != ted:
        v.chyba(f"spojení dodatků je zastaralé vůči smlouvám: počítáno nad "
                f"{vstup.get('smluv')} smlouvami (otisk {vstup.get('otisk')}), "
                f"teď jich je {ted['smluv']} (otisk {ted['otisk']}) — spustit "
                "pipeline/dodatky.py")
        return

    souhrn = d.get("souhrn") or {}
    dvojite = souhrn.get("dvojite_zapocteno_czk") or 0
    nesparovanych = souhrn.get("nesparovanych") or 0
    objem_ns = souhrn.get("objem_nesparovanych_czk") or 0

    retezy = d.get("retezy") or []
    # Uložené částky se přepočítají z článků řetězu toutéž funkcí. První
    # verze místo toho tvrdila invariant „platná ≤ naivní součet" — a spadla
    # na záporných dodatcích (méněpráce), kde součet legitimně klesne pod
    # maximum. Přepočet nepředpokládá nic o datech, jen že výpočet je týž.
    from pipeline.dodatky import platna_castka

    # Na haléře, ne přesnou rovností: Python 3.12 sčítá floaty kompenzovaně
    # a vyjde mu 2448907.3839999996 tam, kde 3.11 v CI uložil 2448907.384.
    # Kontrola pak padala podle toho, na které verzi běžela.
    def _hal(x: float | None) -> float | None:
        return None if x is None else round(x, 2)

    spatne = 0
    for r in retezy:
        castky = [x.get("castka_czk") for x in [r.get("puvodni") or {}, *(r.get("dodatky") or [])]
                  if x.get("castka_czk") is not None]
        ocek_platna = platna_castka(castky)
        ocek_soucet = sum(castky) if castky else None
        if (_hal(r.get("castka_platna_czk")) != _hal(ocek_platna)
                or _hal(r.get("castka_naivni_soucet_czk")) != _hal(ocek_soucet)):
            spatne += 1
    if spatne:
        v.chyba(f"{spatne} řetězů má uložené částky jiné, než vychází z jejich článků — "
                "chyba ve výpočtu, spustit pipeline/dodatky.py")
        return

    v.projde(f"dodatky: {len(retezy)} řetězů, prostý součet by nadhodnotil o "
             f"{dvojite / 1e6:.0f} mil Kč")

    if nesparovanych:
        v.varuj(f"{nesparovanych} dodatků se nepodařilo spojit s původní smlouvou "
                f"({objem_ns / 1e6:.0f} mil Kč). Jejich předmět popisuje jen změnu "
                "(„mění se rozsah plnění“), takže na text není co chytit — "
                "objem u nich zůstává nadhodnocený")


def kontrola_dom(v: Vysledek) -> None:
    """Žádná stránka nesmí přerůst rozpočet vykreslených uzlů.

    Stalo se: /hlasovani vykreslovalo všech 12 349 hlasování naráz,
    250 289 uzlů, a stránka se na telefonu nenačetla vůbec. Opravou bylo
    dávkové vykreslování; tahle kontrola hlídá, aby se to nevrátilo —
    a hlídá to na SESTAVENÉM webu, protože v datech to vidět není.
    """
    dist = Path(__file__).resolve().parent / "web" / "dist"
    if not dist.exists():
        v.varuj("web není sestavený (web/dist chybí) — rozpočet DOM uzlů se nekontroloval")
        return

    stranky: list[tuple[int, str]] = []
    for cesta in dist.rglob("*.html"):
        try:
            html = cesta.read_text(encoding="utf-8", errors="replace")
        except OSError as e:
            v.chyba(f"{cesta} nejde přečíst: {e}")
            return
        stranky.append((len(_OTEVIRACI_TAG.findall(html)), str(cesta.relative_to(dist))))

    if not stranky:
        v.varuj("web/dist neobsahuje žádné HTML — rozpočet DOM uzlů se nekontroloval")
        return

    stranky.sort(reverse=True)

    def mezerou(n: int) -> str:
        return f"{n:,}".replace(",", " ")

    pres_strop = [(n, c) for n, c in stranky if n > STROP_UZLU]
    if pres_strop:
        vypis = ", ".join(f"{c} ({mezerou(n)} uzlů)" for n, c in pres_strop[:5])
        v.chyba(
            f"stránka přerůstá rozpočet {mezerou(STROP_UZLU)} uzlů a na telefonu se "
            f"nemusí načíst: {vypis}. Vykresluj po dávkách (CastiPoCastech), "
            "ne všechno naráz."
        )
        return

    blizko = [(n, c) for n, c in stranky if n > VAROVANI_UZLU]
    nejvic, kde = stranky[0]
    if blizko:
        vypis = ", ".join(f"{c} ({mezerou(n)} uzlů)" for n, c in blizko[:5])
        v.varuj(f"stránka se blíží rozpočtu {mezerou(STROP_UZLU)} uzlů: {vypis}")
    else:
        v.projde(f"žádná z {len(stranky)} stránek nepřerůstá rozpočet uzlů "
                 f"(nejvíc {mezerou(nejvic)} v {kde})")


def kontrola_vysvedceni(v: Vysledek) -> None:
    """Vysvědčení nesmí tvrdit víc, než audit unese.

    Tři věci, které by se tiše rozešly:

    1. ÚPLNOST PROTI NEZÁVISLÉMU SOUČTU. Souhrn i součty se počítají z týchž
       rozebraných řádků, takže porovnat je navzájem nic neodhalí — kdyby
       projekt při čtení vypadl, sedělo by to dál. Jediné číslo, které
       nevzniká z řádků, je součtový řádek CELKEM v sešitu, a proti němu se
       proto porovnává. Chytí to i opačný případ, kdy se do projektů připletly
       řádky známkovací stupnice (mají v prvním sloupci taky čísla 1–5) —
       jednou už se to stalo a souhrn hlásil 43 projektů místo 38.

    2. ČERSTVOST PODKLADU. Sešit je ruční podklad a mění se výměnou souboru.
       Kdyby po jeho změně převod nedoběhl — třeba proto, že v CI chybí
       openpyxl — web by dál publikoval stará čísla a nic by neupozornilo.
       Otisk se proto počítá ze sešitu, ne z času souboru (git mtime
       nezachovává). Stejná pojistka jako u dodatků.

    3. „NEDOHLEDÁNO" MEZI NESPLNĚNÝMI. Sedm z dvanácti „pětek" u slibů
       z programového prohlášení je nenález, ne doložené nesplnění. Kdyby
       příznak `dolozeno` vypadl, web by je začal počítat mezi nesplněné —
       a tvrdil by o radnici něco, co z dat neplyne.
    """
    d = nacti("vysvedceni/audit.json")
    if d is None:
        v.varuj("vysvědčení koalici není sestavené (pipeline/vysvedceni.py) — "
                "sekce /vysvedceni bude prázdná")
        return

    projekty = d.get("projekty") or []
    sliby = d.get("sliby") or []
    souhrn = d.get("souhrn") or {}
    if not projekty:
        v.chyba("vysvědčení nemá žádné projekty — změnila se struktura sešitu?")
        return

    # Čerstvost: otisk uložený při převodu musí sedět na dnešní sešit.
    sesit = Path(__file__).resolve().parent / "web" / "public" / (d.get("sesit") or "").lstrip("/")
    if not (d.get("sesit") and sesit.exists()):
        v.chyba(f"vysvědčení: podkladový sešit chybí ({sesit}) — publikovaná "
                f"čísla by nešlo ověřit proti podkladu")
        return
    ted = hashlib.sha256(sesit.read_bytes()).hexdigest()
    if d.get("otisk_sesitu") != ted:
        v.chyba("vysvědčení: podkladový sešit se změnil, ale data k němu "
                "nedoběhla — spusť `python3 pipeline/vysvedceni.py`. "
                "Web by jinak publikoval stará čísla pod novým podkladem")
        return

    # Úplnost proti součtu, který spočítal sešit, ne my.
    celkem = d.get("celkem_ze_sesitu")
    if not celkem:
        v.chyba("vysvědčení: v sešitu chybí souhrnný řádek CELKEM — bez něj "
                "nejde ověřit, že se při čtení neztratil projekt")
        return
    rozdily = []
    for klic, ocekavano in celkem.items():
        z_radku = sum(p.get(klic) or 0 for p in projekty)
        if abs(z_radku - (ocekavano or 0)) > 1:
            rozdily.append(f"{klic}: řádky {z_radku:,.0f} vs. sešit {(ocekavano or 0):,.0f}")
    if rozdily:
        v.chyba("vysvědčení: součet řádků nesedí na CELKEM ze sešitu, nejspíš "
                "se ztratil nebo přibyl projekt — " + "; ".join(rozdily))
        return

    if souhrn.get("projektu") != len(projekty):
        v.chyba(f"vysvědčení: souhrn hlásí {souhrn.get('projektu')} projektů, "
                f"řádků je {len(projekty)}")
        return

    # Nenález se nesmí vydávat za doložené nesplnění.
    nedohledane = [s for s in sliby if not s.get("dolozeno")]
    if sliby and not nedohledane:
        v.chyba("vysvědčení: žádný slib není označený jako nedohledaný. "
                "V podkladu jich je sedm — bez příznaku by je web počítal "
                "mezi nesplněné, což z dat neplyne")
        return

    bez_zdroju = [p for p in projekty if not (p.get("zdroje") or [])]
    if bez_zdroju:
        v.varuj(f"{len(bez_zdroju)} z {len(projekty)} projektů vysvědčení nemá uvedený zdroj — "
                f"u hodnocení radnice musí jít každé tvrzení ověřit")
    else:
        v.projde(f"vysvědčení: {len(projekty)} projektů, každý se zdrojem; "
                 f"{len(nedohledane)} slibů vedeno jako nedohledané, ne nesplněné")


def kontrola_zprav(v: Vysledek) -> None:
    """Zprávy psané modelem: žádné číslo mimo podklad, žádná bez zdroje.

    Totéž síto, kterým zpráva prošla při psaní (`lib.zpravy_kontrola`), se tu
    pouští znovu nad uloženým textem. Kdyby někdo text v repozitáři upravil
    ručně nebo se rozešel s podkladem, nevyjde.
    """
    from lib.zpravy_kontrola import zkontroluj

    soubory = sorted(glob.glob(str(DATA / "zpravy" / "clanky" / "*.json")))
    if not soubory:
        v.projde("zprávy z dat zatím nevznikly — není co kontrolovat")
        return

    koren = Path(__file__).parent / "config"
    platne = {t["id"] for t in json.loads((koren / "tagy.json").read_text(encoding="utf-8"))["tagy"]}
    nastaveni = json.loads((koren / "zpravy.json").read_text(encoding="utf-8"))["text"]

    vadne: list[str] = []
    znama_id: set[str] = set()
    v_redakci = 0
    for f in soubory:
        z = json.loads(Path(f).read_text(encoding="utf-8"))
        znama_id.add(z.get("id"))
        problemy = list(zkontroluj(z, z.get("podklad") or {}, nastaveni))
        if not z.get("podklad"):
            problemy.append("chybí podklad, proti kterému se text ověřuje")
        if not [x for x in z.get("zdroje") or [] if str(x.get("url") or "").startswith("http")]:
            problemy.append("nemá žádný odkaz na zdroj")
        if not z.get("temata") or set(z["temata"]) - platne:
            problemy.append("témata chybí nebo nejsou z číselníku")
        korektura = (z.get("kontrola") or {}).get("korektura")
        if korektura == "ceka":
            # Čeká na schválení na stránce /redakce. Ven se nedostane (viz
            # pipeline.vydavani.uvolnit), takže to není chyba dat.
            v_redakci += 1
        elif korektura != "ok":
            problemy.append("neprošla korekturou")
        try:
            date.fromisoformat(z.get("zverejnit") or "")
        except ValueError:
            problemy.append("nemá platné datum zveřejnění")
        if Path(f).stem != z.get("id"):
            problemy.append("název souboru nesouhlasí s id")
        if problemy:
            vadne.append(f"{Path(f).stem}: {problemy[0]}")

    vydano = (nacti("zpravy/vydano.json") or {}).get("vydano") or []
    sirotci = [x["id"] for x in vydano if x["id"] not in znama_id]
    if sirotci:
        vadne.append(f"vydano.json odkazuje na {len(sirotci)} zpráv, které neexistují ({sirotci[0]})")

    if vadne:
        v.chyba(f"{len(vadne)} zpráv z dat neprošlo kontrolou — např. {vadne[0]}")
        return
    if v_redakci:
        v.varuj(f"{v_redakci} zpráv čeká na schválení v redakci (/redakce) — do té doby nevyjdou")
    ceka = len(soubory) - len(vydano) - v_redakci
    if ceka == 0:
        v.varuj(f"fronta zpráv je prázdná ({len(vydano)} vydaných) — zítra nevyjde nic, "
                f"dokud týdenní běh nenapíše další")
    else:
        v.projde(f"zprávy z dat: {len(vydano)} vydaných, {ceka} ve frontě, čísla sedí s podklady")


KONTROLY = [
    ("částky v usneseních", kontrola_castek),
    ("falešné nuly", kontrola_falesnych_nul),
    ("stáří zdrojů", kontrola_stari),
    ("hlasování za usneseními", kontrola_hlasovani_za_usnesenimi),
    ("provázání dat", kontrola_provazani),
    ("číselník tagů", kontrola_tagu),
    ("týdenní vydání", kontrola_vydani),
    ("souřadnice", kontrola_souradnic),
    ("znaky sekcí", kontrola_znaku),
    ("řetěz komise → rada", kontrola_retezu_komisi),
    ("dodatky ke smlouvám", kontrola_dodatku),
    ("vysvědčení koalici", kontrola_vysvedceni),
    ("zprávy z dat", kontrola_zprav),
    ("rozpočet DOM uzlů", kontrola_dom),
]


def main() -> int:
    p = argparse.ArgumentParser(description="Kontrola dat před publikací")
    p.add_argument("--tvrde", action="store_true",
                   help="varování se počítají jako chyby")
    p.add_argument("--jen-dom", action="store_true",
                   help="jen rozpočet DOM uzlů nad sestaveným webem; chybějící web/dist je chyba")
    p.add_argument("--bez-dom", action="store_true",
                   help="vynechá rozpočet DOM uzlů (web ještě není sestavený)")
    args = p.parse_args()

    # Rozpočet DOM se dá změřit jen na sestaveném webu, ostatní kontroly mají
    # naopak rozhodnout, JESTLI se web vůbec sestaví. V týdenním běhu proto
    # jedou nadvakrát: `--bez-dom` před sestavením, `--jen-dom` po něm. Dokud
    # běžela jedna kontrola před sestavením, rozpočet se v CI neměřil nikdy —
    # pokaždé jen ohlásil, že web/dist chybí.
    kontroly = KONTROLY
    if args.jen_dom:
        kontroly = [k for k in KONTROLY if k[1] is kontrola_dom]
    elif args.bez_dom:
        kontroly = [k for k in KONTROLY if k[1] is not kontrola_dom]

    v = Vysledek()
    print("=" * 66)
    print("  KONTROLA DAT PŘED PUBLIKACÍ")
    print("=" * 66)

    for nazev, fn in kontroly:
        try:
            fn(v)
        except Exception as e:  # noqa: BLE001
            v.chyba(f"kontrola „{nazev}“ sama spadla: {e}")

    for text in v.ok:
        print(f"  ✓  {text}")
    for text in v.varovani:
        print(f"  !  {text}")
    for text in v.chyby:
        print(f"  ✗  {text}")

    print("=" * 66)
    # S `--jen-dom` je nesestavený web chyba, ne varování: kontrola, která
    # neměla co měřit, nesmí projít jako splněná.
    nezmereno = args.jen_dom and any("nekontroloval" in t for t in v.varovani)
    selhalo = bool(v.chyby) or (args.tvrde and bool(v.varovani)) or nezmereno
    if selhalo:
        print("  NEPROŠLO — web nepublikovat, dokud se to nespraví.")
    else:
        print(f"  V pořádku. {len(v.ok)} kontrol prošlo, {len(v.varovani)} varování.")
    print("=" * 66)
    return 1 if selhalo else 0


if __name__ == "__main__":
    raise SystemExit(main())
