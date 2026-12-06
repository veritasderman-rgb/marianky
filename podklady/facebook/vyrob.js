// Z šablony sablony.html udělá PNG pro Facebook.
// Spuštění z kořene repozitáře: node podklady/facebook/vyrob.js
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1800, height: 1500 } });
  await p.goto('file://' + path.join(__dirname, 'sablony.html'), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  for (const [id, soubor] of [['cover', 'uvodni-fotka-1640x624'], ['profil', 'profilovy-obrazek-800x800'], ['zprava', 'prispevek-zprava-1080x1350'], ['cislo', 'prispevek-cislo-1080x1080']]) {
    await p.locator('#' + id).screenshot({ path: path.join(__dirname, soubor + '.png') });
  }
  await b.close();
})();
