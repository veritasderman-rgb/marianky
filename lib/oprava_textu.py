"""Oprava textu vytaženého z PDF, kde sazba použila písmo bez mapy znaků.

Poppler pak místo písmen vrátí kódy glyfů. V archivu zpravodaje se to
děje třemi způsoby a každý se řeší jinak:

1. Jen háčkovaná písmena jsou špatně („SenioĜi“, „LáznČ“, „DaĖová“).
   Zbytek slova je v pořádku, takže se znak dá bezpečně vrátit —
   `oprav_znaky()`.
2. Celý úsek je posunutý o 29 pozic („QGLYLGXiOQtSĜtVWXS“ =
   „ndividuálnípřístup“). Mezery a velká písmena se při tom ztratily,
   takže dekódováním vznikne slepenec bez mezer. Úsek se proto vyhazuje —
   `bez_smeti()`. Bývá to text vložené grafiky nebo inzerátu.
3. Úsek je v cizím bloku Unicode („ŬǀĢƚŶĂϮϬϮϯ“). Také se vyhazuje.

Čistič nic nedomýšlí: co nejde vrátit jistě, to zmizí, a v datech po
něm nezůstane vymyšlené slovo.
"""
from __future__ import annotations

import re
import unicodedata

# --- 1) jednotlivé znaky uvnitř jinak čitelného slova ----------------------

# „Č“ uvnitř slova psaného malými je ve skutečnosti „ě“ (znČní, LáznČ, MČsto).
# Slovo psané verzálkami (VÁNOČNÍ) ani zkratku (SsČR) to nesmí zasáhnout.
_E_UVNITR = re.compile(r"(?<=[a-záčďéěíňóřšťúůýž])Č(?=[a-záčďéěíňóřšťúůýž]|\b)(?!len\b)|(?<=\b[BDFHKLMNPRSTVZ])Č(?=[a-záčďéěíňóřšťúůýž]{2})")
_PRED_VELKYM = re.compile(r"\bý(?=[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]\b)")          # „ýR“ → „ČR“
_PEVNE = {
    "KAåDOR2þ1Ì": "KAŽDOROČNÍ",
}


_SLOVNIK: dict[str, int] | None = None
_PRESNE: dict[str, int] = {}
_SPOJ = "\u2063"            # neviditelná značka: „tady možná mezera nepatří“
_OKRAJE = " .,;:!?()„“\"'–-/"


def _slovnik() -> dict[str, int]:
    """Kolikrát se které slovo vyskytuje v archivu zpravodaje. Slouží jen
    k rozhodnutí, jestli dva úlomky („Mariá“ + „nské“) patří k sobě."""
    global _SLOVNIK
    if _SLOVNIK is None:
        from collections import Counter
        from pathlib import Path

        pocty: Counter[str] = Counter()
        presne: Counter[str] = Counter()
        koren = Path(__file__).resolve().parent.parent / "data" / "zpravodaj" / "text"
        for soubor in sorted(koren.glob("*.txt")):
            text = unicodedata.normalize("NFC", soubor.read_text(encoding="utf-8", errors="ignore"))
            slova = re.findall(r"[^\W\d_]{3,}", text)
            presne.update(slova)
            pocty.update(s.lower() for s in slova)
        _SLOVNIK = dict(pocty)
        _PRESNE.update(presne)
    return _SLOVNIK


def _spoj_ulomky(text: str) -> str:
    """Sazba s rozloženou diakritikou vkládá za háček mezeru („Lá zně“).
    Úlomky se spojí jen tam, kde spojením vznikne slovo známé z archivu."""
    if _SPOJ not in text:
        return text
    slovnik = _slovnik()

    def zname(casti: list[str]) -> bool:
        slovo = "".join(casti).strip(_OKRAJE).lower()
        return len(slovo) >= 4 and slovnik.get(slovo, 0) >= 3

    def retez(m: re.Match) -> str:
        casti = m.group(0).split(_SPOJ)
        ven: list[str] = []
        i = 0
        while i < len(casti):
            for j in range(len(casti), i + 1, -1):
                if zname(casti[i:j]):
                    ven.append("".join(casti[i:j]))
                    i = j
                    break
            else:
                ven.append(casti[i])
                i += 1
        return " ".join(ven)

    return re.sub(rf"[^\s{_SPOJ}]+(?:{_SPOJ}[^\s{_SPOJ}]+)+", retez, text).replace(_SPOJ, " ")


# písmena, která v češtině nejsou a ve slově jinak čitelném zastupují háček
_S_E = str.maketrans({"Ĝ": "ř", "Ė": "ň", "Ĥ": "ů", "Ǝ": "ř", "ƽ": "ů", "Ģ": "ě", "þ": "č"})
_S_T = str.maketrans({"Ĝ": "ř", "Ė": "ň", "Ĥ": "ů", "Ǝ": "ř", "ƽ": "ů", "Ģ": "ť", "þ": "č"})
_JEDNOTLIVE = _S_T
# písmena z Latin Extended-A, která čeština nemá — dvě v jednom slově znamenají rozsypaný kód
_NECESKE = re.compile(r"[^\W\d_a-zA-ZÀ-ÿČĎĚŇŘŠŤŮŽčďěňřšťůž]")


def _oprav_slovo(m: re.Match) -> str:
    slovo = m.group(0)
    opravene = slovo.translate(_JEDNOTLIVE)
    # jen když po opravě zbude obyčejné české slovo a původní nebylo rozsypané celé
    if _CIZI_BLOK.search(opravene) or _ZNACKA.search(opravene) or len(_NECESKE.findall(opravene)) >= 2:
        return slovo
    if _je_smeti(_CIZI_BLOK.sub("a", slovo)):
        return slovo
    return opravene


def oprav_znaky(text: str) -> str:
    """Vrátí háčkovaná písmena tam, kde je zbytek slova čitelný."""
    if not text:
        return text
    for spatne, dobre in _PEVNE.items():
        text = text.replace(spatne, dobre)
    text = text.replace("\u037e", ";")                  # řecký otazník vypadá jako středník
    # „Ģ“ je v jedné sazbě „ě“ (vedle Ǝ/ƽ), v druhé „ť“ (vedle Ĝ/Ĥ)
    global _JEDNOTLIVE
    _JEDNOTLIVE = _S_E if re.search("[Ǝƽ]", text) else _S_T
    if re.search("[ı\u0300-\u036f]", text):
        # „ı“ bez tečky: čárka patří jemu, i když ji sazba pověsila až na další znak
        text = unicodedata.normalize("NFD", text)
        text = re.sub("ı ?\u0301", "í", text)
        text = re.sub("ı([a-z])\u0301", r"í\1", text)
        text = re.sub(r"([\u0300-\u036f]) (?=[a-záčďéěíňóřšťúůýž])", rf"\1{_SPOJ}", text)
        text = _spoj_ulomky(unicodedata.normalize("NFC", text))
        text = re.sub("[\\u0300-\\u036f]", "", text)      # co se s písmenem neslilo
    text = _E_UVNITR.sub("ě", text)
    text = _PRED_VELKYM.sub("Č", text)
    return re.sub(r"\S*[ĜĖĤƎƽĢþ]\S*", _oprav_slovo, text)


# --- 2) a 3) nečitelné úseky -----------------------------------------------

_ZNACKA = re.compile(r"[þåãĜĖĤêðÿìĢ\x7f-\x9f]")
_CIZI_BLOK = re.compile("[\\u0180-\\u02af\\u0370-\\u03ff\\u2c60-\\u2c7f]")
# osamělé malé písmeno mezi velkými: v posunutém písmu vycházejí á/é/í jako i/p/t
_POSUN = re.compile(r"[D-Z]{2}[ipt][D-Z\]]|[D-Z][ipt][D-Z]{2}")
_SYMBOLY = re.compile(r"[<>^|\\]")
_VELKE = re.compile(r"[A-Z]")
# po odebrání českých písmen s diakritikou zbudou jen cizí (À, ý v roli Č apod.)
_CESKE_PRYC = str.maketrans("", "", "áéíóúýÁÉÍÓÚÝ")
_PISMENO = re.compile(r"[^\W\d_]")


def _je_smeti(slovo: str) -> bool:
    """Je tohle slovo rozsypaný kód glyfů?"""
    velkych = len(_VELKE.findall(slovo))
    if _CIZI_BLOK.search(slovo):
        return True
    if re.search(r"[\x7f-\x9fÿ]", slovo):
        return True
    if _ZNACKA.search(slovo) and (velkych >= 2 or re.search(r"[þåãĜĖĤêðìĢ][A-Z]", slovo)):
        return True
    if _POSUN.search(slovo) and not re.search(r"[a-hj-oq-sv-zá-ž]", slovo):
        return True
    if _SYMBOLY.search(slovo) and velkych >= 2 and not re.search(r"[a-záčďéěíňóřšťúůýž]{3}", slovo):
        return True
    return False


def _mozna_smeti(slovo: str) -> bool:
    """Slovo, které samo jisté není, ale vedle jistého smetí k němu patří:
    samé velké D–Z, číslice a interpunkce (posunutá malá písmena)."""
    return bool(re.fullmatch(r"[D-Z0-9\W_]+", slovo)) or not _PISMENO.search(slovo)


def _vycisti_radek(radek: str) -> str:
    slova = radek.split(" ")
    jiste = [bool(s) and _je_smeti(s) for s in slova]
    if not any(jiste):
        return radek
    s_pismeny = [i for i, s in enumerate(slova) if _PISMENO.search(s)]
    # celý řádek mizí, jen když v něm nezbývá nic čitelného — datum, čas
    # nebo název akce vedle rozsypané grafiky se zachovají
    citelnych = sum(
        1 for i in s_pismeny
        if not jiste[i] and not _mozna_smeti(slova[i])
        and re.search(r"[^\W\d_]{3}", slova[i]) and not _NECESKE.search(slova[i])
        and not re.search(r"[À-ÿ]", slova[i].translate(_CESKE_PRYC))
    )
    if citelnych == 0:
        return ""
    pryc = list(jiste)
    # nejistá slova mizí, jen když na jisté smetí přímo navazují
    for smer in (1, -1):
        rozsah = range(len(slova)) if smer == 1 else range(len(slova) - 1, -1, -1)
        for i in rozsah:
            j = i - smer
            if 0 <= j < len(slova) and pryc[j] and not pryc[i] and slova[i] and _mozna_smeti(slova[i]):
                pryc[i] = True
    return " ".join(s for s, p in zip(slova, pryc) if not p)


def bez_smeti(text: str) -> str:
    """Vyhodí úseky, které jsou místo písmen kódy glyfů. Čitelný text nechá."""
    if not text or not (_ZNACKA.search(text) or _CIZI_BLOK.search(text) or _POSUN.search(text)):
        return text
    radky = [_vycisti_radek(r) for r in text.split("\n")]
    text = "\n".join(radky)
    text = re.sub(r"[ \t]{2,}", " ", text)
    text = re.sub(r" +\n", "\n", text)
    text = re.sub(r"\n(?:[•■\-–\s]*\n)+", "\n\n", text)      # osiřelé odrážky
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


# --- 4) zatoulané velké písmeno uprostřed slova ----------------------------

_ZATOULANE = re.compile(r"(?<![^\W\d_])[^\W\d_]*[a-záčďéěíňóřšťúůýž][A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ][a-záčďéěíňóřšťúůýž][^\W\d_]*")


def oprav_velikost(text: str) -> str:
    """Kapitálky v sazbě nechají uprostřed slova velké písmeno („ošetŘení“).
    Opraví se jen slovo, které archiv zná psané malými a takhle ho nezná —
    názvy jako SportMaria nebo PechaKucha proto zůstanou."""
    if not text or not _ZATOULANE.search(text):
        return text
    slovnik = _slovnik()

    def oprav(m: re.Match) -> str:
        slovo = m.group(0)
        if sum(1 for z in slovo[1:] if z.isupper()) != 1:
            return slovo
        male = slovo[0] + slovo[1:].lower()
        if slovnik.get(male.lower(), 0) >= 5 and _PRESNE.get(slovo, 0) <= 3 \
                and _PRESNE.get(male, 0) + _PRESNE.get(male.lower(), 0) >= 5:
            return male
        return slovo

    return _ZATOULANE.sub(oprav, text)


# --- 5) slova slepená při převodu HTML na text ------------------------------

# názvy psané dohromady schválně; doplňuje je slovník z archivu zpravodaje
_SCHVALNE = (
    "SportMari", "SwissHouse", "PechaKuch", "RealizaceDom", "InterCora", "CzechTourism",
    "ClickPark", "SmartGuid", "ParkingCentr", "DiscGolf", "EnergyBroker", "FortiGate",
    "CleanLife", "CzechInvest", "CityVizor", "CykloEgrensis", "GridServices", "TyfloCentr",
    "SmartSoft", "TeamViewer", "SwissOtel", "PepeHolz", "DistriFood", "WhiteGlow",
    "InfoInvest", "HotelServis", "HolidayCheck", "Archaeo", "WorkShop", "PostBellum",
    "HateFree", "FullGuard", "EasyPark", "VirusKiller", "RegioPanter", "PrimaCare",
    "OptiPlex", "BoulderClub", "ExpedicniKamera", "TroubleGang", "CzechTrade", "CzechPoint",
    "ZhengZhou", "SummerFest", "SolarEnergie", "SalonBels", "RailReklam", "MasterCard",
    "KafkaOrte", "InterJet", "InstaBene", "HealthCare", "AstraZeneca", "TripAdvisor",
    "TicketLine", "StarDance", "PowerPoint", "MuayThai", "PoolDance", "EuroReality",
    "DataStat", "CityLights", "ChristmasBrass", "AutoCont", "DigiKoalice", "UklidmeCesko",
    "YouTube", "WhatsApp", "McDonald", "LinkedIn", "PayPal", "JavaScript", "MeToo",
    "ModellBrno", "ExpoTrenčín", "StartPoint", "QuikRead", "ThornStep", "RuhrTrienale",
    "ChildrenFund", "CashlessPioneers", "TaipeiCity", "CzechInfoline", "BarometrZdravi",
    "LigaSeverozápad", "DivokejZapad", "MovienMarien", "NamikawaTsuzumi", "FotoŠkoda",
    "CestaPramene", "EgroNet", "DiplArch", "SeveroZápadní", "MariánskoLázeňsk",
    "DigiLab", "DataPlán", "PodPanoramou", "EkoAkvári", "MolCup", "GasNet", "DogOut",
    "TravelTrade", "ColorMax", "UniCredit", "SpaRun", "CinemArt", "MetroNET",
)
_SLEPENE = re.compile(r"(?<![^\W\d_])[^\W\d_]*[a-záčďéěíňóřšťúůýž]{2}[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ][a-záčďéěíňóřšťúůýž]{2}[^\W\d_]*")
_ZA_TECKOU = re.compile(r"(?<![\w@/.])([^\W\d_]{3,}[.!?:;)])(?=[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ][a-záčďéěíňóřšťúůýž])")
_ADRESA = re.compile(r"@|://|www\.|\.(?:cz|com|eu|org|net|sk|de|ly)\b", re.I)
_ZA_KC = re.compile(r"\bKč(?=[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ])")
_ZA_ZKRATKOU = re.compile(r"\b(ML|ČR|EU|UNESCO|DPH)(?=[a-záčďéěíňóřšťúůýž]{4})")


def rozlep(text: str) -> str:
    """Vrátí mezeru mezi slova, která slepil převod HTML na text
    („hodinTěšíme“, „RussoHrají:“, „hodin.Otevírací“). Sběrač už odstavce
    odděluje, tohle opravuje data stažená dřív."""
    if not text:
        return text
    slovnik = _slovnik()

    def rozdel(m: re.Match) -> str:
        slovo = m.group(0)
        if slovo.startswith(_SCHVALNE) or _PRESNE.get(slovo, 0) >= 2:
            return slovo
        casti = re.split(r"(?<=[a-záčďéěíňóřšťúůýž]{2})(?=[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ][a-záčďéěíňóřšťúůýž]{2})", slovo)
        # obě půlky musí být slova, jinak je to jméno (McCartney, DeVito)
        if all(slovnik.get(c.lower(), 0) >= 2 or len(c) >= 6 for c in casti):
            return " ".join(casti)
        return slovo

    def kus(m: re.Match) -> str:
        cast = m.group(0)
        if _ADRESA.search(cast):                    # odkazy a e-maily nechat být
            return cast
        cast = _SLEPENE.sub(rozdel, cast)
        cast = _ZA_TECKOU.sub(r"\1 ", cast)
        cast = _ZA_KC.sub("Kč ", cast)
        return _ZA_ZKRATKOU.sub(r"\1 ", cast)

    return re.sub(r"\S+", kus, text)


def oprav_text(text: str) -> str:
    """Vše pro text z PDF: vrátí, co vrátit jde, a vyhodí nečitelný zbytek."""
    return oprav_velikost(bez_smeti(oprav_znaky(text)))
