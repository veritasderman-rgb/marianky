// Pojistka proti názvům psaným VERZÁLKAMI.
//
// Stránky názvy převádějí přes `bezVerzalek` (src/lib/text.ts), jenže ta
// schválně nesahá na smíšený text („Odměna jednatelce společnosti TECHNICKÝ
// A DOPRAVNÍ SERVIS, s.r.o.“) a některé výpisy tisknou data přímo. Tenhle
// krok po buildu proto v hotových souborech nahradí pár názvů, které se
// v datech opakují tisíckrát a jejichž správný zápis známe.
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

export default function nazvyPoBuildu() {
  return {
    name: 'nazvy-po-buildu',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        let zmeneno = 0;
        for (const soubor of projdi(fileURLToPath(dir), [])) {
          const text = fs.readFileSync(soubor, 'utf-8');
          if (!VZOR.test(text)) continue;
          VZOR.lastIndex = 0;
          fs.writeFileSync(soubor, text.replace(VZOR, (z) => MAPA.get(z) ?? z));
          zmeneno++;
        }
        logger.info(`názvy bez verzálek: upraveno ${zmeneno} souborů`);
      },
    },
  };
}
