/**
 * GET /api/odber-potvrdit?e=…&d=…&p=…
 *
 * Odkaz z potvrzovacího e-mailu. Ověří podpis a platnost, zapíše adresu
 * do seznamu v Resendu a přesměruje na stránku /odber s výsledkem.
 */
const { WEB, nastaveni, overOdkaz, resend } = require('./_odber');

function zpet(res, stav) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Location', `${WEB}/odber?stav=${stav}`);
  return res.status(303).end();
}

module.exports = async (req, res) => {
  const n = nastaveni();
  if (!n) return zpet(res, 'nenastaveno');

  const { e, d, p } = req.query || {};
  const email = String(e || '').trim().toLowerCase();
  const stav = overOdkaz(email, d, p, n.tajemstvi);
  if (stav !== 'ok') return zpet(res, stav);

  const novy = await resend(n, 'POST', '/contacts', {
    email,
    unsubscribed: false,
    segments: [{ id: n.segment }],
  });
  if (novy.ok) return zpet(res, 'potvrzeno');

  // Kontakt už v Resendu je (třeba se dřív odhlásil): přidat do seznamu
  // a odběr znovu zapnout. Kliknutí na potvrzovací odkaz je jeho souhlas.
  const doSeznamu = await resend(n, 'POST', `/contacts/${encodeURIComponent(email)}/segments/${n.segment}`);
  const zapnout = await resend(n, 'PATCH', `/contacts/${encodeURIComponent(email)}`, { unsubscribed: false });
  // Potvrdit jen tehdy, když prošlo obojí: kontakt v segmentu, který už odběr
  // zapnutý nemá, by dostal „potvrzeno“ a žádný e-mail by mu nepřišel.
  if (doSeznamu.ok && zapnout.ok) return zpet(res, 'potvrzeno');

  console.error('odber-potvrdit: Resend vrátil', novy.status, doSeznamu.status, zapnout.status);
  return zpet(res, 'chyba');
};
