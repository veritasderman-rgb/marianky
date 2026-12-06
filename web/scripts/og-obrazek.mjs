/**
 * Vyrobí `public/og-obrazek.png` — výchozí obrázek pro náhled při sdílení.
 *
 * Facebook SVG nebere, proto PNG 1200 × 630 (poměr, který sítě čekají).
 * Kresba je tatáž kolonáda jako `src/components/Znacka.astro`, v barvách
 * hlavičky webu: černý podklad, tyrkysová a zlatá. Spouští se ručně, když
 * se změní značka nebo jméno webu:
 *
 *   node scripts/og-obrazek.mjs
 *
 * Fonty se berou ze systému (Inter), ne z Google Fonts — skript nesmí
 * záviset na síti.
 */
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const VYSTUP = fileURLToPath(new URL('../public/og-obrazek.png', import.meta.url));

const SLOUPY = [
  { x: 15.8, y: 35.2, h: 20.8, zlaty: false },
  { x: 22.6, y: 36.0, h: 20.0, zlaty: true },
  { x: 29.4, y: 30.2, h: 25.8, zlaty: false },
  { x: 36.2, y: 30.0, h: 26.0, zlaty: true },
  { x: 43.0, y: 41.4, h: 14.6, zlaty: false },
];

const znacka = `
<svg viewBox="0 0 64 64" width="360" height="360" fill="#fff">
  <circle cx="32" cy="1.15" r="0.95"/>
  <path d="M29.5 4.2a2.5 2.5 0 0 1 5 0z"/>
  <rect x="28.4" y="4.1" width="7.2" height="1.8" rx="0.7"/>
  <path d="M9.4 30A22.6 22.6 0 0 1 54.6 30" fill="none" stroke="#fff" stroke-width="3.1" stroke-linecap="round"/>
  <path d="M14.2 30A17.8 17.8 0 0 1 49.8 30" fill="none" stroke="#fff" stroke-width="1.1" stroke-linecap="round"/>
  <rect x="5.4" y="28.6" width="8" height="1.9" rx="0.8"/><rect x="6.8" y="30.5" width="5.2" height="23"/><rect x="5.4" y="53.5" width="8" height="1.9" rx="0.8"/>
  <rect x="50.6" y="28.6" width="8" height="1.9" rx="0.8"/><rect x="52" y="30.5" width="5.2" height="23"/><rect x="50.6" y="53.5" width="8" height="1.9" rx="0.8"/>
  ${SLOUPY.map(
    (s) =>
      `<g fill="${s.zlaty ? '#d4a24c' : '#fff'}"><rect x="${s.x - 1.4}" y="${s.y}" width="8" height="1.8" rx="0.7"/>` +
      `<rect x="${s.x}" y="${s.y + 1.8}" width="5.2" height="${s.h - 1.8}"/></g>`,
  ).join('')}
  <rect x="3.6" y="56" width="56.8" height="3.4" rx="1.7"/>
</svg>`;

const html = `<!doctype html><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0 }
  body { width: 1200px; height: 630px; background: #000; color: #fff; font-family: Inter, 'DejaVu Sans', sans-serif;
         position: relative; overflow: hidden }
  .pruh { position: absolute; inset: 0 0 auto 0; height: 14px; background: linear-gradient(90deg, #00b2a8 0 60%, #d4a24c 60% 100%) }
  .obal { position: absolute; inset: 14px 0 0 0; display: flex; align-items: center; gap: 70px; padding: 0 90px }
  h1 { font-size: 92px; line-height: 1.02; font-weight: 800; letter-spacing: -0.02em; margin-bottom: 28px }
  h1 span { color: #00b2a8 }
  p { font-size: 34px; line-height: 1.35; color: rgba(255,255,255,.78) }
  .male { margin-top: 26px; font-size: 26px; color: #d4a24c; letter-spacing: .02em }
</style>
<div class="pruh"></div>
<div class="obal">
  ${znacka}
  <div>
    <h1>Naše Mariánky<br><span>v přehledech</span></h1>
    <p>Veřejný přehled dění v Mariánských Lázních</p>
    <p class="male">usnesení · hlasování · smlouvy · rozpočet · zprávy</p>
  </div>
</div>`;

const prohlizec = await chromium.launch();
try {
  const strana = await prohlizec.newPage({ viewport: { width: 1200, height: 630 } });
  await strana.setContent(html);
  await strana.screenshot({ path: VYSTUP, type: 'png' });
  console.log(`Zapsáno ${VYSTUP}`);
} finally {
  await prohlizec.close();
}
