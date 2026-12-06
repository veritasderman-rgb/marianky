#!/usr/bin/env python3
"""Projde uložené texty ze zpravodaje a opraví, co v nich rozsypalo PDF.

Články vznikají v `pipeline/clanky.py` z PDF, která v repozitáři nejsou —
proto se oprava dělá i nad hotovými daty, ne jen při novém rozkladu.
Stejnou funkci (`lib.oprava_textu.oprav_text`) volá i rozklad, takže nově
stažené číslo už přijde čisté a tenhle skript na něm nic nezmění.

Opravuje články a všechno, co se z nich opisuje dál (časová osa, osy
osob, firem a témat). U textů stažených z webu města navíc vrací mezery
mezi slova slepená při převodu HTML na text („hodinTěšíme“) — sběrač už
odstavce odděluje, ale starší záznamy se znovu nestahují.

Spuštění:
    python3 pipeline/oprav_texty.py            # opraví a vypíše počty
    python3 pipeline/oprav_texty.py --nanecisto
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from lib.core import DATA  # noqa: E402
from lib.oprava_textu import oprav_text, rozlep  # noqa: E402


def _z_pdf_i_webu(text: str) -> str:
    return rozlep(oprav_text(text))


# kde co platí: články jsou z PDF, osy míchají oba zdroje, zbytek je z webu města
KDE = (
    ("zpravodaj/clanky", oprav_text),
    ("casova_osa", _z_pdf_i_webu),
    ("osy", _z_pdf_i_webu),
    ("mesto/novinky.json", rozlep),
    ("mesto/akce.json", rozlep),
    ("mesto/uredni-deska.json", rozlep),
    ("uzemni_plan", rozlep),
)
# pole, která nejsou text ke čtení
NECHAT = {"id", "url", "odkaz", "pdf_odkaz", "zdroj_url", "soubor", "soubory", "cislo", "tagy", "zdroj"}


def _projdi(uzel, zmen: list[int], oprav):
    if isinstance(uzel, str):
        novy = oprav(uzel)
        if novy != uzel:
            zmen[0] += 1
        return novy
    if isinstance(uzel, list):
        return [_projdi(x, zmen, oprav) for x in uzel]
    if isinstance(uzel, dict):
        return {k: (v if k in NECHAT else _projdi(v, zmen, oprav)) for k, v in uzel.items()}
    return uzel


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--nanecisto", action="store_true", help="jen spočítat, nic neukládat")
    args = ap.parse_args()

    souboru = poli = 0
    for cast, oprav in KDE:
        koren = DATA / cast
        for cesta in ([koren] if koren.is_file() else sorted(koren.rglob("*.json"))):
            puvodni = cesta.read_text(encoding="utf-8")
            zmen = [0]
            data = _projdi(json.loads(puvodni), zmen, oprav)
            if not zmen[0]:
                continue
            souboru += 1
            poli += zmen[0]
            if not args.nanecisto:
                odsazeni = 2 if puvodni.startswith("{\n  ") or puvodni.startswith("[\n  ") else None
                text = json.dumps(data, ensure_ascii=False, indent=odsazeni)
                cesta.write_text(text + ("\n" if puvodni.endswith("\n") else ""), encoding="utf-8")
    print(f"opraveno {poli} polí v {souboru} souborech" + (" (nanečisto)" if args.nanecisto else ""))


if __name__ == "__main__":
    main()
