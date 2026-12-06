"""Kanály, kterými zpráva odchází mimo web: Facebook a newsletter (Resend, Brevo).

Každý kanál je vypnutý, dokud běh neuvidí jeho přístupové údaje v prostředí.
„Nenastaveno“ je řádný stav, ne chyba — zapisuje se k vydané zprávě, aby
bylo z dat vidět, proč na Facebooku není.

    Facebook   FB_PAGE_ID, FB_PAGE_TOKEN   (token stránky s oprávněním pages_manage_posts)
    Resend     RESEND_API_KEY              (+ segment a odesílatel v config/zpravy.json)
    Brevo      BREVO_API_KEY               (+ seznam a odesílatel v config/zpravy.json)

Tajné údaje se nikdy nezapisují do dat ani do logu.
"""
from __future__ import annotations

import html
import os
import re
import time
from typing import Any

import requests

from lib.core import UA

GRAPH = "https://graph.facebook.com"
BREVO = "https://api.brevo.com/v3"
RESEND = "https://api.resend.com"


class KanalSelhal(Exception):
    """Kanál odmítl nebo neodpověděl. Zpráva na webu tím netrpí."""


def _bez_tajemstvi(text: str) -> str:
    for nazev in ("FB_PAGE_TOKEN", "BREVO_API_KEY", "RESEND_API_KEY"):
        tajne = os.environ.get(nazev)
        if tajne:
            text = text.replace(tajne, "***")
    return text[:300]


# --------------------------------------------------------------------------
# Web — je zpráva opravdu venku?
# --------------------------------------------------------------------------

def web_je_venku(url: str, cekat_min: float) -> bool:
    """Počká, až nasazený web začne zprávu vracet.

    Facebook si při zveřejnění odkazu hned stáhne náhled. Kdyby příspěvek
    odešel dřív, než se web přestaví, náhled by ukazoval stránku 404 a už
    by se sám neopravil.
    """
    konec = time.time() + cekat_min * 60
    while True:
        try:
            r = requests.get(url, headers={"User-Agent": UA}, timeout=20)
            if r.status_code == 200:
                return True
        except requests.RequestException:
            pass
        if time.time() >= konec:
            return False
        time.sleep(30)


# --------------------------------------------------------------------------
# Facebook
# --------------------------------------------------------------------------

def facebook_nastaven() -> bool:
    return bool(os.environ.get("FB_PAGE_ID") and os.environ.get("FB_PAGE_TOKEN"))


def facebook_prispevek(text: str, odkaz: str) -> str:
    """Zveřejní příspěvek s odkazem na stránce. Vrací ID příspěvku."""
    try:
        r = requests.post(
            f"{GRAPH}/{os.environ['FB_PAGE_ID']}/feed",
            data={"message": text, "link": odkaz, "access_token": os.environ["FB_PAGE_TOKEN"]},
            timeout=60,
        )
        data = r.json()
    except (requests.RequestException, ValueError) as e:
        raise KanalSelhal(_bez_tajemstvi(f"Facebook neodpověděl: {e}")) from e
    if r.status_code != 200 or "id" not in data:
        chyba = (data.get("error") or {}).get("message") or f"HTTP {r.status_code}"
        raise KanalSelhal(_bez_tajemstvi(f"Facebook příspěvek odmítl: {chyba}"))
    return str(data["id"])


# --------------------------------------------------------------------------
# Brevo — týdenní souhrn podle témat
# --------------------------------------------------------------------------

def brevo_nastaveno(cfg: dict) -> bool:
    b = cfg.get("brevo") or {}
    return bool(os.environ.get("BREVO_API_KEY") and b.get("seznam_id")
                and (b.get("odesilatel") or {}).get("email"))


def atribut_tematu(tema: str, prefix: str) -> str:
    """`verejna-zakazka` → `TEMA_VEREJNA_ZAKAZKA`. Brevo chce velká písmena bez pomlček."""
    return prefix + re.sub(r"[^A-Z0-9]+", "_", tema.upper()).strip("_")


def _brevo(metoda: str, cesta: str, telo: dict | None = None) -> Any:
    try:
        r = requests.request(
            metoda, f"{BREVO}{cesta}", json=telo, timeout=60,
            headers={"api-key": os.environ["BREVO_API_KEY"], "accept": "application/json"},
        )
    except requests.RequestException as e:
        raise KanalSelhal(_bez_tajemstvi(f"Brevo neodpovědělo: {e}")) from e
    if r.status_code >= 400:
        raise KanalSelhal(_bez_tajemstvi(f"Brevo vrátilo {r.status_code}: {r.text}"))
    return r.json() if r.content else {}


def brevo_zaloz_atributy(temata: list[str], prefix: str) -> list[str]:
    """Jednorázově založí u kontaktů zaškrtávací atribut pro každé téma a `…VSE`."""
    existujici = {a["name"] for a in _brevo("GET", "/contacts/attributes").get("attributes", [])}
    nove = []
    for nazev in [atribut_tematu(t, prefix) for t in temata] + [prefix + "VSE"]:
        if nazev not in existujici:
            _brevo("POST", f"/contacts/attributes/normal/{nazev}", {"type": "boolean"})
            nove.append(nazev)
    return nove


def souhrn_html(zpravy: list[dict], web: str, nazvy_temat: dict[str, str], prefix: str) -> str:
    """HTML týdenního souhrnu.

    Každá zpráva je jeden odstavec obalený podmínkou nad atributy kontaktu:
    odběratel ji uvidí, když má zaškrtnuté aspoň jedno její téma nebo „vše“.
    Jeden e-mail pro všechny, obsah se liší až při odeslání — odběratel tří
    témat tak nedostane tři e-maily.
    """
    e = html.escape
    bloky = []
    for z in zpravy:
        podminka = " or ".join(
            f"contact.{a}" for a in [atribut_tematu(t, prefix) for t in z["temata"]] + [prefix + "VSE"])
        temata = ", ".join(nazvy_temat.get(t, t) for t in z["temata"])
        odkaz = f"{web}/zpravy/{z['id']}"
        bloky.append(
            f'<p style="margin:0 0 22px 0;font-family:Georgia,serif;font-size:16px;line-height:1.5;color:#1f2933;">'
            f"{{% if {podminka} %}}"
            f'<a href="{e(odkaz)}" style="color:#1f2933;font-weight:bold;text-decoration:none;font-size:18px;">'
            f"{e(z['titulek'])}</a><br>"
            f"{e(z['kratce']['newsletter'])}<br>"
            f'<span style="font-size:13px;color:#616e7c;">{e(temata)}</span>'
            f"{{% endif %}}</p>")
    return (
        '<!doctype html><html lang="cs"><body style="margin:0;padding:0;background:#f5f2ec;">'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" '
        'style="padding:24px 12px;">'
        '<table role="presentation" width="600" cellpadding="0" cellspacing="0" '
        'style="max-width:600px;width:100%;background:#ffffff;"><tr><td style="padding:28px 30px;">'
        '<p style="margin:0 0 6px 0;font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#1f2933;">'
        "Naše Mariánky v přehledech</p>"
        '<p style="margin:0 0 26px 0;font-family:Arial,sans-serif;font-size:14px;color:#616e7c;">'
        "Zprávy z vašich témat za uplynulý týden</p>"
        + "".join(bloky) +
        '<p style="margin:26px 0 0 0;font-family:Arial,sans-serif;font-size:14px;color:#1f2933;">'
        f'Všechny zprávy týdne najdete na <a href="{e(web)}/zpravy" style="color:#1f2933;">webu</a>.</p>'
        '<p style="margin:26px 0 0 0;font-family:Arial,sans-serif;font-size:12px;line-height:1.5;color:#616e7c;">'
        "Zprávy sestavuje jazykový model z veřejných dat města; čísla se strojově ověřují proti zdrojům. "
        'Témata si změníte nebo odběr zrušíte <a href="{{ unsubscribe }}" style="color:#616e7c;">tady</a>.</p>'
        "</td></tr></table></td></tr></table></body></html>")


def brevo_souhrn(zpravy: list[dict], cfg: dict, nazvy_temat: dict[str, str], oznaceni: str) -> dict:
    """Založí kampaň s týdenním souhrnem; v režimu „odeslat“ ji i odešle."""
    b = cfg["brevo"]
    kampan = _brevo("POST", "/emailCampaigns", {
        "name": f"Zprávy {oznaceni}",
        "subject": f"Zprávy z Mariánských Lázní: {zpravy[0]['titulek']}"[:150],
        "sender": {"name": b["odesilatel"]["jmeno"], "email": b["odesilatel"]["email"]},
        "htmlContent": souhrn_html(zpravy, cfg["web"], nazvy_temat, b["prefix_atributu"]),
        "recipients": {"listIds": [int(b["seznam_id"])]},
    })
    kid = kampan.get("id")
    if not kid:
        raise KanalSelhal("Brevo nevrátilo ID kampaně")
    if b.get("rezim") == "odeslat":
        _brevo("POST", f"/emailCampaigns/{kid}/sendNow")
        return {"stav": "ok", "kampan_id": kid, "rezim": "odeslano"}
    return {"stav": "ok", "kampan_id": kid, "rezim": "koncept"}


# --------------------------------------------------------------------------
# Resend — týdenní e-mail odběratelům
# --------------------------------------------------------------------------

def resend_nastaveno(cfg: dict) -> bool:
    r = cfg.get("resend") or {}
    return bool(os.environ.get("RESEND_API_KEY") and r.get("segment_id")
                and (r.get("odesilatel") or {}).get("email"))


def _resend(metoda: str, cesta: str, telo: dict | None = None) -> Any:
    try:
        r = requests.request(
            metoda, f"{RESEND}{cesta}", json=telo, timeout=60,
            # Resend požadavek bez User-Agent odmítá (403).
            headers={"Authorization": f"Bearer {os.environ['RESEND_API_KEY']}", "User-Agent": UA},
        )
    except requests.RequestException as e:
        raise KanalSelhal(_bez_tajemstvi(f"Resend neodpověděl: {e}")) from e
    if r.status_code >= 400:
        raise KanalSelhal(_bez_tajemstvi(f"Resend vrátil {r.status_code}: {r.text}"))
    return r.json() if r.content else {}


def resend_html(zpravy: list[dict], vydani: dict | None, web: str) -> str:
    """HTML týdenního e-mailu: zprávy týdne a odkaz na týdenní přehled.

    Všichni odběratelé dostávají totéž. Odhlašovací odkaz doplní Resend
    za zástupku `{{{RESEND_UNSUBSCRIBE_URL}}}` každému zvlášť.
    """
    e = html.escape
    bloky = []
    for z in zpravy:
        odkaz = f"{web}/zpravy/{z['id']}"
        bloky.append(
            '<p style="margin:0 0 22px 0;font-family:Georgia,serif;font-size:16px;line-height:1.5;color:#1a1a1a;">'
            f'<a href="{e(odkaz)}" style="color:#1a1a1a;font-weight:bold;text-decoration:none;font-size:18px;">'
            f"{e(z['titulek'])}</a><br>{e(z['kratce']['newsletter'])}</p>")
    prehled = ""
    if vydani:
        polozek = (vydani.get("souhrn") or {}).get("polozek")
        kolik = f" Přibylo v něm {polozek} nových záznamů." if isinstance(polozek, int) and polozek > 0 else ""
        prehled = (
            '<p style="margin:26px 0 0 0;padding:16px 18px;background:#faf8f3;font-family:Arial,sans-serif;'
            'font-size:15px;line-height:1.5;color:#1a1a1a;">'
            f'<a href="{e(web)}/vydani/{e(vydani["id"])}" style="color:#008078;font-weight:bold;">'
            f"Týdenní přehled</a> je na webu.{e(kolik)} Najdete v něm nová usnesení, smlouvy, "
            "úřední desku a akce ve městě.</p>")
    return (
        '<!doctype html><html lang="cs"><body style="margin:0;padding:0;background:#faf8f3;">'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" '
        'style="padding:24px 12px;">'
        '<table role="presentation" width="600" cellpadding="0" cellspacing="0" '
        'style="max-width:600px;width:100%;background:#ffffff;"><tr><td style="padding:28px 30px;">'
        '<p style="margin:0 0 6px 0;font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#1a1a1a;">'
        "Naše Mariánky v přehledech</p>"
        '<p style="margin:0 0 26px 0;font-family:Arial,sans-serif;font-size:14px;color:#616e7c;">'
        "Co je za poslední týden nového</p>"
        + "".join(bloky) + prehled +
        '<p style="margin:26px 0 0 0;font-family:Arial,sans-serif;font-size:12px;line-height:1.5;color:#616e7c;">'
        "Zprávy skládá jazykový model z veřejných dat města a čísla v nich kontrolujeme proti zdrojům. "
        "Nejsme web města. "
        'Odběr zrušíte <a href="{{{RESEND_UNSUBSCRIBE_URL}}}" style="color:#616e7c;">tady</a>.</p>'
        "</td></tr></table></td></tr></table></body></html>")


def resend_souhrn(zpravy: list[dict], vydani: dict | None, cfg: dict, oznaceni: str) -> dict:
    """Založí v Resendu rozesílku s týdenním e-mailem; v režimu „odeslat“ ji rovnou odešle."""
    r = cfg["resend"]
    odeslat = r.get("rezim") == "odeslat"
    predmet = zpravy[0]["titulek"] if zpravy else "Týdenní přehled je na webu"
    rozesilka = _resend("POST", "/broadcasts", {
        "name": f"Naše Mariánky {oznaceni}",
        "segment_id": r["segment_id"],
        "from": f"{r['odesilatel']['jmeno']} <{r['odesilatel']['email']}>",
        "subject": f"Naše Mariánky: {predmet}"[:150],
        "html": resend_html(zpravy, vydani, cfg["web"]),
        "send": odeslat,
    })
    rid = rozesilka.get("id")
    if not rid:
        raise KanalSelhal("Resend nevrátil ID rozesílky")
    return {"stav": "ok", "rozesilka_id": rid, "rezim": "odeslano" if odeslat else "koncept"}
