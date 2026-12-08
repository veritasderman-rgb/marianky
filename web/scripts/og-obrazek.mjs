/**
 * Vyrobí `public/og-obrazek.png` — výchozí obrázek pro náhled při sdílení.
 *
 * Facebook SVG nebere, proto PNG 1200 × 630 (poměr, který sítě čekají).
 * Značka ML! na krémovém papíře, vpravo fotka redakce (kolonáda na jaře, celoročně platná),
 * dole tyrkysový pruh — stejně jako FB stránka. Spouští se ručně, když
 * se změní značka nebo jméno webu:
 *
 *   node scripts/og-obrazek.mjs
 *
 * Fonty se berou ze systému (Inter), ne z Google Fonts — skript nesmí
 * záviset na síti.
 */
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const VYSTUP = fileURLToPath(new URL('../public/og-obrazek.png', import.meta.url));

// Fotka redakce vpravo, text na papíře vlevo (na fotce text neleží — DESIGN.md §3.10).
const FOTKA = fileURLToPath(new URL('../src/assets/fotky/redakce-kolonada-jaro.jpg', import.meta.url));
const fotka = `data:image/jpeg;base64,${readFileSync(FOTKA).toString('base64')}`;

const html = `<!doctype html><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0 }
  body { width: 1200px; height: 630px; background: #faf8f3; color: #111; font-family: Inter, 'DejaVu Sans', sans-serif;
         position: relative; overflow: hidden }
  .fotka { position: absolute; top: 0; right: 0; width: 470px; height: 616px; background: url(${fotka}) center/cover }
  .pruh { position: absolute; inset: auto 0 0 0; height: 14px; background: #00b2a8 }
  .obal { position: absolute; top: 0; left: 0; width: 730px; height: 616px; padding: 70px 64px; display: flex; flex-direction: column; justify-content: center }
  .logo { display: flex; align-items: center; gap: 22px; margin-bottom: 44px }
  .ml { width: 110px; height: 110px; border-radius: 22px; background: #00b2a8; color: #fff; font-weight: 900; font-size: 50px;
        letter-spacing: -0.03em; display: flex; align-items: center; justify-content: center }
  .jmeno b { display: block; font-size: 40px; font-weight: 900; letter-spacing: 0.01em }
  .jmeno span { font-size: 26px; color: #008078; font-weight: 700 }
  h1 { font-size: 64px; line-height: 1.05; font-weight: 900; letter-spacing: -0.025em; margin-bottom: 22px }
  p { font-size: 25px; line-height: 1.35; color: #444 }
  .male { margin-top: 22px; font-family: 'JetBrains Mono', 'DejaVu Sans Mono', monospace; font-size: 17px; color: #008078 }
</style>
<div class="fotka"></div>
<div class="obal">
  <div class="logo"><div class="ml">ML!</div><div class="jmeno"><b>MARIÁNKY</b><span>víte, co se děje</span></div></div>
  <h1>S námi to víte dřív.</h1>
  <p>Co se děje na radnici a v Mariánkách, každý den na jednom místě.</p>
  <p class="male">usnesení · hlasování · smlouvy · rozpočet · zprávy</p>
</div>
<div class="pruh"></div>`;

const prohlizec = await chromium.launch();
try {
  const strana = await prohlizec.newPage({ viewport: { width: 1200, height: 630 } });
  await strana.setContent(html);
  await strana.screenshot({ path: VYSTUP, type: 'png' });
  console.log(`Zapsáno ${VYSTUP}`);
} finally {
  await prohlizec.close();
}
