"""Strojová kontrola zprávy proti podkladu.

Zásada projektu: čísla a jména se propisují z dat, ne z generovaného textu.
Model text píše, ale tenhle modul rozhoduje, jestli smí ven. Je schválně
hloupý a přísný — neposuzuje smysl (to dělá korektura druhým modelem), jen
to, co se dá ověřit bez úsudku:

    cisla   — každé číslo v textu musí být v podkladu, nebo být zaokrouhlením
              čísla z podkladu (120 395 → 120 tisíc, 1 099 995 → 1,1 milionu)
    citace  — co je v uvozovkách a má aspoň čtyři slova, musí v podkladu stát
              doslova
    opis    — text nesmí převzít souvislý kus zdrojového článku (zpravodaj je
              autorské dílo města; přebíráme fakta, ne formulace)
    rozsah  — délka titulku, perexu a těla

Používá ho `pipeline.zpravy` při psaní a znovu `kontrola.py` před publikací,
takže text, který by se v repozitáři někdo pokusil upravit ručně, projde
stejným sítem jako ten od modelu.
"""
from __future__ import annotations

import math
import re
import unicodedata
from typing import Any, Iterable

# Číslo s volitelnými mezerami po tisících a desetinnou čárkou.
# „120 395“, „1,2“, „2026“, „724,5“. Pevná i úzká nezlomitelná mezera.
_CISLO = re.compile(r"(?<![\w,])\d{1,3}(?:[   ]\d{3})+(?:,\d+)?(?![\w])|(?<![\w,])\d+(?:,\d+)?")
_UVOZOVKY = re.compile(r"[„“\"]([^„“”\"]{3,}?)[“”\"]")


def cisla_v_textu(text: str) -> list[float]:
    out = []
    for m in _CISLO.finditer(text or ""):
        s = re.sub(r"[   ]", "", m.group(0)).replace(",", ".")
        try:
            out.append(float(s))
        except ValueError:
            continue
    return out


def _zaokrouhleni(v: float) -> set[float]:
    """Podoby, ve kterých smí být částka v textu napsaná."""
    v = abs(v)
    out = {v, float(round(v))}
    # Letopočty se nezaokrouhlují — „2026“ by jinak povolilo číslo 2.
    if v < 1000 or (1900 <= v <= 2100 and float(v).is_integer()):
        return out
    for delitel in (1e3, 1e6, 1e9):
        if v < delitel:
            continue
        podil = v / delitel
        for mist in (0, 1, 2):
            nasobek = 10 ** mist
            # Zaokrouhlení i oříznutí: „přes 1,2 milionu“ u 1 260 200.
            out.add(round(podil, mist))
            out.add(math.floor(podil * nasobek) / nasobek)
    return out


def povolena_cisla(podklad: Any) -> set[float]:
    """Všechna čísla, která se v podkladu vyskytují, a jejich zaokrouhlení."""
    out: set[float] = set()

    def projdi(x: Any) -> None:
        if isinstance(x, bool) or x is None:
            return
        if isinstance(x, (int, float)):
            out.update(_zaokrouhleni(float(x)))
        elif isinstance(x, str):
            for c in cisla_v_textu(x):
                out.update(_zaokrouhleni(c))
        elif isinstance(x, dict):
            for v in x.values():
                projdi(v)
        elif isinstance(x, (list, tuple)):
            for v in x:
                projdi(v)

    projdi(podklad)
    return out


def _stejne(a: float, povolena: Iterable[float]) -> bool:
    return any(abs(a - b) < 0.005 for b in povolena)


def _retezce(x: Any) -> Iterable[str]:
    if isinstance(x, str):
        yield x
    elif isinstance(x, dict):
        for v in x.values():
            yield from _retezce(v)
    elif isinstance(x, (list, tuple)):
        for v in x:
            yield from _retezce(v)


def _norm(text: str) -> str:
    """Sjednotí mezery, uvozovky a pomlčky, aby se doslovnost dala porovnat."""
    t = unicodedata.normalize("NFC", text or "")
    t = re.sub(r"[  \s]+", " ", t)
    t = re.sub(r"[„“”\"]", '"', t)
    t = re.sub(r"[–—]", "-", t)
    return t.strip()


def _slova(text: str) -> list[str]:
    return re.findall(r"\w+", (text or "").lower())


def cely_text(zprava: dict) -> str:
    """Všechno, co čtenář uvidí — včetně krátkých verzí pro další kanály."""
    casti = [zprava.get("titulek", ""), zprava.get("perex", "")]
    for o in zprava.get("odstavce") or []:
        casti += [o.get("mezititulek") or "", o.get("text") or ""]
    kratce = zprava.get("kratce") or {}
    casti += [kratce.get("facebook") or "", kratce.get("newsletter") or ""]
    return "\n".join(c for c in casti if c)


def zkontroluj(zprava: dict, podklad: dict, nastaveni: dict | None = None) -> list[str]:
    """Vrátí seznam výhrad. Prázdný seznam = text smí pokračovat ke korektuře."""
    n = {"nejmene_slov": 110, "nejvys_slov": 420, "nejvys_titulek_znaku": 110,
         "nejvys_perex_znaku": 380, **(nastaveni or {})}
    vyhrady: list[str] = []
    text = cely_text(zprava)

    # ---- čísla ----
    povolena = povolena_cisla(podklad)
    cizi = sorted({c for c in cisla_v_textu(text) if not _stejne(c, povolena)})
    if cizi:
        hezky = ", ".join(f"{c:g}".replace(".", ",") for c in cizi[:8])
        vyhrady.append(
            f"čísla, která nejsou v podkladu ani nejsou jeho zaokrouhlením: {hezky}. "
            f"Nic nepočítej (součty, rozdíly, podíly) a nepřidávej údaje mimo podklad.")

    # ---- citace ----
    zdroj = _norm(" \n ".join(_retezce(podklad)))
    for m in _UVOZOVKY.finditer(text):
        uryvek = _norm(m.group(1)).strip(' "')
        if len(_slova(uryvek)) >= 4 and uryvek.rstrip(".,!?") not in zdroj:
            vyhrady.append(f"text v uvozovkách není v podkladu doslova: „{uryvek[:90]}“")

    # ---- opis zdrojového článku ----
    zdrojovy = (podklad.get("clanek") or {}).get("text") if isinstance(podklad, dict) else None
    if zdrojovy:
        bez_citaci = _UVOZOVKY.sub(" ", "\n".join(
            [zprava.get("perex", "")] + [o.get("text") or "" for o in zprava.get("odstavce") or []]))
        s_zdroj = " ".join(_slova(zdrojovy))
        s_text = _slova(bez_citaci)
        delka = 9
        for i in range(0, max(0, len(s_text) - delka + 1)):
            okno = " ".join(s_text[i:i + delka])
            if okno in s_zdroj:
                vyhrady.append(f"převzatá formulace ze zdrojového článku: „{okno}…“ — přepiš vlastními slovy")
                break

    # ---- rozsah ----
    titulek, perex = zprava.get("titulek") or "", zprava.get("perex") or ""
    if not titulek.strip() or len(titulek) > n["nejvys_titulek_znaku"]:
        vyhrady.append(f"titulek má {len(titulek)} znaků, smí mít 1–{n['nejvys_titulek_znaku']}")
    if not perex.strip() or len(perex) > n["nejvys_perex_znaku"]:
        vyhrady.append(f"perex má {len(perex)} znaků, smí mít 1–{n['nejvys_perex_znaku']}")
    odstavce = zprava.get("odstavce") or []
    slov = len(_slova(perex)) + sum(len(_slova(o.get("text") or "")) for o in odstavce)
    if not odstavce or not (n["nejmene_slov"] <= slov <= n["nejvys_slov"]):
        vyhrady.append(f"text má {slov} slov, smí mít {n['nejmene_slov']}–{n['nejvys_slov']}")

    return vyhrady
