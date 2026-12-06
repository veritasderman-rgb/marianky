// Pojistka proti názvům psaným VERZÁLKAMI.
//
// Stránky názvy převádějí přes `bezVerzalek` (src/lib/text.ts), jenže ta
// schválně nesahá na smíšený text („Odměna jednatelce společnosti TECHNICKÝ
// A DOPRAVNÍ SERVIS, s.r.o.“) a některé výpisy tisknou data přímo. Tenhle
// krok po buildu proto v hotových souborech nahradí pár názvů, které se
// v datech opakují tisíckrát a jejichž správný zápis známe.
//
// Druhá oprava: některé názvy firem mají v registru místo zalomení řádku
// doslovné „\n“ (zpětné lomítko a n), např. „SWIETELSKY stavební s.r.o.\n
// odštěpený závod…“. V HTML se nahradí mezerou, ale jen v textu stránky
// a v čitelných atributech (title, alt, aria-label, content, placeholder).
// Obsah <script>, <style>, <pre>, <code> a ostatní atributy (data-tip nese
// JSON) se nemění. JSON a XML soubory se v tomhle kroku nemění vůbec.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const NAZVY = [
  ['TECHNICKÝ A DOPRAVNÍ SERVIS', 'Technický a dopravní servis'],
  ['TECHNICKÝ A DOPRAVNÍ', 'Technický a dopravní'],
  ['ZÁPADOČESKÝ SYMFONICKÝ ORCHESTR MARIÁNSKÉ LÁZNĚ', 'Západočeský symfonický orchestr Mariánské Lázně'],
  ['ZÁPADOČESKÝ SYMFONICKÝ ORCHESTR', 'Západočeský symfonický orchestr'],
  ['SPRÁVA MĚSTSKÝCH SPORTOVIŠŤ', 'Správa městských sportovišť'],
  ['SPRÁVY MĚSTSKÝCH SPORTOVIŠŤ', 'Správy městských sportovišť'],
  ['MĚSTSKÁ DOPRAVA Mariánské Lázně', 'Městská doprava Mariánské Lázně'],
  ['DEVELOP CENTRUM', 'Develop Centrum'],
  ['PARKING CENTRUM', 'Parking Centrum'],
  ['LÁZEŇSKÉ LESY', 'Lázeňské lesy'],
  ['MĚSTSKÉ DIVADLO', 'Městské divadlo'],
  ['CENTRUM DENNÍCH SLUŽEB', 'Centrum denních služeb'],
  ['STAROSTOVÉ A NEZÁVISLÍ', 'Starostové a nezávislí'],
  ['AUTOMOTO KLUB MARIÁNSKÉ LÁZNĚ', 'Automoto klub Mariánské Lázně'],
  ['DODÁVKY ENERGIÍ', 'Dodávky energií'],
  ['ODBĚROVÝ DIAGRAM', 'odběrový diagram'],
  ['UJEDNÁNÍ O CENĚ', 'ujednání o ceně'],
  ['PLATEBNÍ KALENDÁŘ', 'platební kalendář'],
  // překlepy ve zdroji (názvy usnesení a smluv)
  ['KArlovarsk', 'Karlovarsk'],
  ['MAriánsk', 'Mariánsk'],
  ['CHopina', 'Chopina'],
  ['n apodporu', 'na podporu'],
];
const VZOR = new RegExp(NAZVY.map(([z]) => z.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
const MAPA = new Map(NAZVY);

function projdi(slozka, ven) {
  for (const p of fs.readdirSync(slozka, { withFileTypes: true })) {
    const cesta = path.join(slozka, p.name);
    if (p.isDirectory()) {
      if (p.name !== 'pagefind' && p.name !== '_astro') projdi(cesta, ven);
    } else if (/\.(html|json|xml)$/.test(p.name)) ven.push(cesta);
  }
  return ven;
}

/* Doslovné „\n“, před kterým nestojí další zpětné lomítko („\\n“ je
   escapované lomítko v JSON a to se nechá být). */
const LOMITKO_N = /(?<!\\)\\n/g;
/* Bloky, do kterých se nesahá, a značky (s ohledem na uvozovky v atributech). */
const KUSY =
  /(<script\b[\s\S]*?<\/script\s*>|<style\b[\s\S]*?<\/style\s*>|<pre\b[\s\S]*?<\/pre\s*>|<code\b[\s\S]*?<\/code\s*>|<textarea\b[\s\S]*?<\/textarea\s*>|<!--[\s\S]*?-->|<[a-zA-Z\/!][^"'>]*(?:(?:"[^"]*"|'[^']*')[^"'>]*)*>)/;
const CITELNE_ATRIBUTY = /(\s(?:title|alt|aria-label|content|placeholder)=)("[^"]*"|'[^']*')/gi;

export function bezLomitkaN(html) {
  if (!html.includes('\\n')) return html;
  const casti = html.split(KUSY);
  for (let i = 0; i < casti.length; i++) {
    const c = casti[i];
    if (!c || !c.includes('\\n')) continue;
    if (i % 2 === 0) {
      casti[i] = c.replace(LOMITKO_N, ' ');
    } else if (c[0] === '<' && /^<[a-zA-Z]/.test(c) && !/^<(script|style|pre|code|textarea)\b/i.test(c)) {
      casti[i] = c.replace(CITELNE_ATRIBUTY, (cele, jmeno, hodnota) => jmeno + hodnota.replace(LOMITKO_N, ' '));
    }
  }
  return casti.join('');
}

export default function nazvyPoBuildu() {
  return {
    name: 'nazvy-po-buildu',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        let zmeneno = 0;
        let lomitek = 0;
        for (const soubor of projdi(fileURLToPath(dir), [])) {
          const text = fs.readFileSync(soubor, 'utf-8');
          let novy = text;
          if (VZOR.test(novy)) {
            VZOR.lastIndex = 0;
            novy = novy.replace(VZOR, (z) => MAPA.get(z) ?? z);
          }
          VZOR.lastIndex = 0;
          if (soubor.endsWith('.html')) {
            const bez = bezLomitkaN(novy);
            if (bez !== novy) lomitek++;
            novy = bez;
          }
          if (novy !== text) {
            fs.writeFileSync(soubor, novy);
            zmeneno++;
          }
        }
        logger.info(`názvy bez verzálek a bez doslovného \\n: upraveno ${zmeneno} souborů (z toho \\n v ${lomitek})`);
      },
    },
  };
}
