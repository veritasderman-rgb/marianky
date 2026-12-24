/**
 * POST /api/odber  { email }
 *
 * Nikoho nepřihlašuje. Jen pošle na zadanou adresu e-mail s podepsaným
 * odkazem; do seznamu se člověk dostane až po kliknutí (api/odber-potvrdit).
 * Bez toho by šlo přihlásit kohokoli cizího.
 *
 * Odpověď je stejná, ať adresa v seznamu už je, nebo ne — formulář tak
 * neprozradí, kdo odebírá.
 */
const { WEB, nastaveni, platnyEmail, odkazPotvrzeni, resend, PLATNOST_ODKAZU_H } = require('./_odber');

/* Strop požadavků z jedné adresy. Drží se jen v paměti běžící instance. */
const STROP = 5;
const OKNO_MS = 10 * 60 * 1000;
const pokusy = new Map();

function prilisCasto(req, ted = Date.now()) {
  const ip = String((req.headers && req.headers['x-forwarded-for']) || '').split(',')[0].trim();
  if (!ip) return false;
  const nedavne = (pokusy.get(ip) || []).filter((t) => ted - t < OKNO_MS);
  if (nedavne.length >= STROP) return true;
  nedavne.push(ted);
  if (pokusy.size > 5000) pokusy.clear();
  pokusy.set(ip, nedavne);
  return false;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ stav: 'chyba', zprava: 'Jen POST.' });
  }
  const n = nastaveni();
  if (!n) return res.status(503).json({ stav: 'nenastaveno', zprava: 'Odběr zatím není zapnutý.' });

  const telo = typeof req.body === 'object' && req.body !== null ? req.body : {};
  // Past na roboty: pole, které člověk nevidí. Vyplněné = tiše zahodit.
  if (telo.web) return res.status(200).json({ stav: 'ok' });

  const email = String(telo.email || '').trim().toLowerCase();
  if (!platnyEmail(email)) {
    return res.status(400).json({ stav: 'chyba', zprava: 'Tohle nevypadá jako e-mailová adresa.' });
  }

  if (prilisCasto(req)) {
    return res.status(429).json({ stav: 'chyba', zprava: 'Příliš mnoho pokusů. Zkuste to prosím za pár minut.' });
  }

  const odkaz = odkazPotvrzeni(email, n.tajemstvi);
  const odpoved = await resend(n, 'POST', '/emails', {
    from: n.odesilatel,
    to: [email],
    subject: 'Potvrďte odběr novinek z Našich Mariánek',
    text:
      'Dobrý den,\n\n' +
      'někdo (snad vy) zadal tuhle adresu k odběru novinek z webu Mariánky.\n' +
      'Odběr potvrdíte kliknutím na odkaz:\n\n' +
      `${odkaz}\n\n` +
      `Odkaz platí ${PLATNOST_ODKAZU_H} hodin. Jednou týdně pak dostanete e-mail s tím, co na webu přibylo.\n` +
      'Když to nebyli vy, nic nedělejte. Bez potvrzení vám nic dalšího nepošleme.\n\n' +
      `Mariánky\n${WEB}\n`,
    html:
      '<p>Dobrý den,</p>' +
      '<p>někdo (snad vy) zadal tuhle adresu k odběru novinek z webu Mariánky.</p>' +
      `<p><a href="${odkaz}" style="font-weight:bold">Potvrdit odběr</a></p>` +
      `<p>Odkaz platí ${PLATNOST_ODKAZU_H} hodin. Jednou týdně pak dostanete e-mail s tím, co na webu přibylo.</p>` +
      '<p>Když to nebyli vy, nic nedělejte. Bez potvrzení vám nic dalšího nepošleme.</p>' +
      `<p style="color:#666">Mariánky · <a href="${WEB}" style="color:#666">${WEB.replace(/^https?:\/\//, '')}</a></p>`,
  });
  if (!odpoved.ok) {
    console.error('odber: Resend vrátil', odpoved.status, odpoved.data && odpoved.data.name);
    return res.status(502).json({ stav: 'chyba', zprava: 'E-mail se nepodařilo odeslat. Zkuste to prosím později.' });
  }
  return res.status(200).json({ stav: 'ok' });
};
