/**
 * Vyrobí `public/og-obrazek.png` — výchozí obrázek pro náhled při sdílení.
 *
 * Facebook SVG nebere, proto PNG 1200 × 630 (poměr, který sítě čekají).
 * Logo Hlas (tmavá bublina s bílým ML a tyrkysovým „!“) na krémovém papíře,
 * vpravo fotka redakce (kolonáda na jaře, celoročně platná), dole tyrkysový
 * pruh. Spouští se ručně, když se změní značka nebo jméno webu:
 *
 *   node scripts/og-obrazek.mjs
 *
 * Be Vietnam Pro se zkusí načíst z Google Fonts. Bez sítě obrázek vznikne
 * se systémovým písmem (Inter) — zkontrolujte ho, než ho commitnete.
 */
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

// Stejná bublina jako src/components/LogoHlas.astro, barvy natvrdo.
const LOGO = `<svg viewBox="0 0 64 56" width="124" height="108" aria-hidden="true">
  <rect x="2" y="2" width="60" height="40" rx="9" fill="#101f21"/>
  <path d="M11 40 L9.5 54 L26 40 Z" fill="#101f21"/>
  <path d="M9 34V10h6.2l3.8 11.2L22.8 10H29v24h-5.4V21.5L20.6 30h-3.2l-3-8.5V34ZM31.5 10h5.6v19h8.4v5H31.5Z" fill="#ffffff"/>
  <path d="M48.4 10h6.8l-1 16.4h-4.8Z" fill="#00b2a8"/>
  <circle cx="51.8" cy="30.9" r="3.2" fill="#00b2a8"/>
</svg>`;

const VYSTUP = fileURLToPath(new URL('../public/og-obrazek.png', import.meta.url));

// Fotka redakce vpravo, text na papíře vlevo (na fotce text neleží — DESIGN.md §3.10).
const FOTKA = fileURLToPath(new URL('../src/assets/fotky/redakce-kolonada-jaro.jpg', import.meta.url));
const fotka = `data:image/jpeg;base64,${readFileSync(FOTKA).toString('base64')}`;

const html = `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;700;900&family=JetBrains+Mono:wght@400&display=block">
<style>
  * { box-sizing: border-box; margin: 0 }
  body { width: 1200px; height: 630px; background: #faf8f3; color: #101f21; font-family: 'Be Vietnam Pro', Inter, 'DejaVu Sans', sans-serif;
         position: relative; overflow: hidden }
  .fotka { position: absolute; top: 0; right: 0; width: 470px; height: 616px; background: url(${fotka}) center/cover }
  .pruh { position: absolute; inset: auto 0 0 0; height: 14px; background: #00b2a8 }
  .obal { position: absolute; top: 0; left: 0; width: 730px; height: 616px; padding: 70px 64px; display: flex; flex-direction: column; justify-content: center }
  .logo { display: flex; align-items: center; gap: 22px; margin-bottom: 44px }
  .jmeno b { display: block; font-size: 40px; font-weight: 900; letter-spacing: 0.01em }
  .jmeno span { font-size: 26px; color: #00655e; font-weight: 700 }
  h1 { font-size: 64px; line-height: 1.05; font-weight: 900; letter-spacing: -0.025em; margin-bottom: 22px }
  p { font-size: 25px; line-height: 1.35; color: #3d4a4b }
  .male { margin-top: 22px; font-family: 'JetBrains Mono', 'DejaVu Sans Mono', monospace; font-size: 17px; color: #00655e }
</style>
<div class="fotka"></div>
<div class="obal">
  <div class="logo">${LOGO}<div class="jmeno"><b>MARIÁNKY</b><span>víte, co se děje</span></div></div>
  <h1>S námi to víte dřív.</h1>
  <p>Co se děje na radnici a v Mariánkách, každý den na jednom místě.</p>
  <p class="male">usnesení · hlasování · smlouvy · rozpočet · zprávy</p>
</div>
<div class="pruh"></div>`;

const prohlizec = await chromium.launch();
try {
  const strana = await prohlizec.newPage({ viewport: { width: 1200, height: 630 } });
  await strana.setContent(html, { waitUntil: 'networkidle' }).catch(() => {});
  await strana.evaluate(() => document.fonts.ready);
  await strana.screenshot({ path: VYSTUP, type: 'png' });
  console.log(`Zapsáno ${VYSTUP}`);
} finally {
  await prohlizec.close();
}
