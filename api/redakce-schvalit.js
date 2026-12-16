/**
 * POST /api/redakce-schvalit  { id, heslo }
 *
 * Schválí zprávu, která čeká v redakci (stránka /redakce): v jejím souboru
 * v repozitáři přepne `kontrola.korektura` z „ceka“ na „ok“ a pustí denní
 * vydání, aby zpráva vyšla hned a nečekala do rána.
 *
 * Tajné údaje žijí jen v nastavení projektu na Vercelu:
 *   REDAKCE_HESLO   heslo, které se zadává na stránce /redakce (dlouhé, náhodné)
 *   REDAKCE_GITHUB  token GitHubu jen pro tento repozitář:
 *                   Contents: read and write, Actions: read and write
 * Neveřejné, ale ne tajné:
 *   REDAKCE_REPO    výchozí „veritasderman-rgb/marianky“
 */
const crypto = require('node:crypto');

const REPO = process.env.REDAKCE_REPO || 'veritasderman-rgb/marianky';
const VETEV = 'main';
const PLATNE_ID = /^[a-z0-9][a-z0-9_-]{0,150}$/i;

function stejne(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

async function github(token, metoda, cesta, telo) {
  const r = await fetch(`https://api.github.com/repos/${REPO}${cesta}`, {
    method: metoda,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'marianky-redakce',
      ...(telo ? { 'Content-Type': 'application/json' } : {}),
    },
    body: telo ? JSON.stringify(telo) : undefined,
  });
  let data = null;
  try {
    data = await r.json();
  } catch {
    /* 204 nemá tělo */
  }
  return { ok: r.ok, status: r.status, data };
}

function dnesVPraze() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague' }).format(new Date());
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ stav: 'chyba', zprava: 'Jen POST.' });
  }
  const { REDAKCE_HESLO, REDAKCE_GITHUB } = process.env;
  if (!REDAKCE_HESLO || !REDAKCE_GITHUB) {
    return res.status(503).json({ stav: 'nenastaveno', zprava: 'Schvalování zatím není zapnuté.' });
  }

  const telo = typeof req.body === 'object' && req.body !== null ? req.body : {};
  // Zdržení zpomalí hádání hesla; funkce jinak odpovídá hned.
  await new Promise((r) => setTimeout(r, 800));
  if (!stejne(telo.heslo || '', REDAKCE_HESLO)) {
    return res.status(401).json({ stav: 'chyba', zprava: 'Heslo nesedí.' });
  }
  const id = String(telo.id || '');
  if (!PLATNE_ID.test(id)) {
    return res.status(400).json({ stav: 'chyba', zprava: 'Neplatné id zprávy.' });
  }

  const cesta = `/contents/data/zpravy/clanky/${id}.json`;
  const soubor = await github(REDAKCE_GITHUB, 'GET', `${cesta}?ref=${VETEV}`);
  if (soubor.status === 404) {
    return res.status(404).json({ stav: 'chyba', zprava: 'Zpráva v repozitáři není.' });
  }
  if (!soubor.ok || !soubor.data || !soubor.data.content) {
    console.error('redakce: čtení selhalo', soubor.status);
    return res.status(502).json({ stav: 'chyba', zprava: 'Zprávu se nepodařilo načíst.' });
  }

  let zprava;
  try {
    zprava = JSON.parse(Buffer.from(soubor.data.content, 'base64').toString('utf8'));
  } catch {
    return res.status(502).json({ stav: 'chyba', zprava: 'Soubor zprávy je poškozený.' });
  }
  const kontrola = zprava.kontrola || {};
  if (kontrola.korektura === 'ok') {
    return res.status(200).json({ stav: 'ok', zprava: 'Už byla schválená dřív.' });
  }
  if (kontrola.korektura !== 'ceka') {
    return res.status(409).json({ stav: 'chyba', zprava: 'Tahle zpráva na schválení nečeká.' });
  }

  const dnes = dnesVPraze();
  zprava.kontrola = { ...kontrola, korektura: 'ok', schvaleno: new Date().toISOString() };
  zprava.modely = { ...(zprava.modely || {}), korektura: 'redakce' };
  // Den, který už minul, by vypadal jako zpětné vydání. Vyjde dnes.
  if (typeof zprava.zverejnit !== 'string' || zprava.zverejnit < dnes) zprava.zverejnit = dnes;

  const zapis = await github(REDAKCE_GITHUB, 'PUT', cesta, {
    message: `Redakce: schváleno ${id}`,
    content: Buffer.from(JSON.stringify(zprava, null, 2) + '\n', 'utf8').toString('base64'),
    sha: soubor.data.sha,
    branch: VETEV,
  });
  if (!zapis.ok) {
    console.error('redakce: zápis selhal', zapis.status);
    return res.status(502).json({ stav: 'chyba', zprava: 'Schválení se nepodařilo uložit. Zkuste to znovu.' });
  }

  if (zprava.zverejnit > dnes) {
    return res.status(200).json({ stav: 'ok', zprava: `Schváleno. Vyjde ${zprava.zverejnit}.` });
  }
  const beh = await github(REDAKCE_GITHUB, 'POST', '/actions/workflows/denni-vydani.yml/dispatches', { ref: VETEV });
  if (!beh.ok) {
    console.error('redakce: denní vydání se nespustilo', beh.status);
    return res.status(200).json({ stav: 'ok', zprava: 'Schváleno. Vyjde při zítřejším ranním vydání.' });
  }
  return res.status(200).json({ stav: 'ok', zprava: 'Schváleno. Vydání běží, zpráva bude venku do několika minut.' });
};
