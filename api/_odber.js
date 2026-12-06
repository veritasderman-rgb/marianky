/**
 * Společné věci pro odběr novinek e-mailem (Resend).
 *
 * Soubor začíná podtržítkem, takže z něj Vercel nedělá veřejnou adresu.
 *
 * Tajné údaje žijí jen v nastavení projektu na Vercelu:
 *   RESEND_API_KEY     klíč k Resendu
 *   ODBER_TAJEMSTVI    náhodný řetězec, kterým se podepisuje potvrzovací odkaz
 * Neveřejné, ale ne tajné:
 *   RESEND_SEGMENT_ID  seznam odběratelů v Resendu
 *   ODBER_ODESILATEL   např. "Naše Mariánky <josef@josefpavlovic.cz>"
 */
const crypto = require('node:crypto');

/* Veřejná adresa webu. Hlavní zápis je v config/zpravy.json (pole `web`);
   funkce ho čte odtud a tahle hodnota je jen pojistka, kdyby se soubor
   do funkce nedostal. */
let WEB = 'https://zpravy.lepsiml.cz';
try {
  WEB = require('../config/zpravy.json').web || WEB;
} catch {
  /* zůstává pojistka */
}
const PLATNOST_ODKAZU_H = 72;

function nastaveni() {
  const { RESEND_API_KEY, ODBER_TAJEMSTVI, RESEND_SEGMENT_ID } = process.env;
  if (!RESEND_API_KEY || !ODBER_TAJEMSTVI || !RESEND_SEGMENT_ID) return null;
  return {
    klic: RESEND_API_KEY,
    tajemstvi: ODBER_TAJEMSTVI,
    segment: RESEND_SEGMENT_ID,
    odesilatel: process.env.ODBER_ODESILATEL || 'Naše Mariánky <josef@josefpavlovic.cz>',
  };
}

function platnyEmail(e) {
  return typeof e === 'string' && e.length <= 254 && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(e);
}

function podpis(email, do_, tajemstvi) {
  return crypto.createHmac('sha256', tajemstvi).update(`${email}\n${do_}`).digest('base64url');
}

function odkazPotvrzeni(email, tajemstvi) {
  const do_ = String(Date.now() + PLATNOST_ODKAZU_H * 3600 * 1000);
  const q = new URLSearchParams({ e: email, d: do_, p: podpis(email, do_, tajemstvi) });
  return `${WEB}/api/odber-potvrdit?${q}`;
}

function overOdkaz(email, do_, p, tajemstvi) {
  if (!platnyEmail(email) || !/^\d{10,16}$/.test(String(do_)) || typeof p !== 'string') return 'neplatny';
  const ocekavany = Buffer.from(podpis(email, String(do_), tajemstvi));
  const dodany = Buffer.from(p);
  if (ocekavany.length !== dodany.length || !crypto.timingSafeEqual(ocekavany, dodany)) return 'neplatny';
  if (Number(do_) < Date.now()) return 'vyprsel';
  return 'ok';
}

async function resend(n, metoda, cesta, telo) {
  const r = await fetch(`https://api.resend.com${cesta}`, {
    method: metoda,
    headers: {
      Authorization: `Bearer ${n.klic}`,
      'Content-Type': 'application/json',
      'User-Agent': 'nase-marianky-odber/1.0',
    },
    body: telo ? JSON.stringify(telo) : undefined,
  });
  let data = null;
  try {
    data = await r.json();
  } catch {
    /* prázdná odpověď */
  }
  return { ok: r.ok, status: r.status, data };
}

module.exports = { WEB, PLATNOST_ODKAZU_H, nastaveni, platnyEmail, odkazPotvrzeni, overOdkaz, resend };
