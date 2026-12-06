/**
 * Úpravy textu z cizích dat, hlavně názvů psaných CELÉ VERZÁLKAMI.
 *
 * PROČ
 * Portál usnesení a rejstříky píšou názvy často celé velkými písmeny:
 * „PRODEJ POZEMKU P.Č. 1234 V K.Ú. MARIÁNSKÉ LÁZNĚ“, „TECHNICKÝ A DOPRAVNÍ
 * SERVIS, s.r.o. (TDS)“. Na webu to křičí a špatně se to čte. Dřívější
 * převod po slovech (`uhladNazev` v `mesto.ts`) navíc dělal „TechnickÝ“,
 * protože část cesty brala jen písmena bez diakritiky.
 *
 * PRAVIDLA
 *   – Mění se jen text, který je celý verzálkami. Smíšený text („ZŠ a MŠ
 *     Mariánské Lázně“, jména osob) se nechává, jak je: velké písmeno
 *     u jména po převodu poznat nejde, takže do něj nesaháme.
 *   – Zkratky zůstávají (RM, ZM, ZŠ, DPH, UNESCO, IČO, s.r.o., č.p., k.ú.,
 *     římské číslice). Slovo bez samohlásky (TDS, ČSÚ) je taky zkratka.
 *   – Místní a vlastní jména ze slovníku dostanou velká písmena zpátky
 *     (Mariánské Lázně, Karlovarský kraj, Úšovice, Hamrníky, ulice).
 *   – Vše je Unicode: hranice slov se hledají přes \p{L}, ne přes \b,
 *     které diakritiku nebere jako písmeno.
 *
 * Soubor nesahá na disk, dá se použít kdekoli (i v prohlížeči).
 */

const PISMENO = /\p{L}/u;
const SAMOHLASKY = /[aeiouyáéěíóúůý]/iu;

/** Zkratky v kanonickém tvaru. Klíč je verzálkami bez okolní interpunkce. */
const ZKRATKY: Map<string, string> = new Map(
  [
    // orgány a úřady
    'RM', 'ZM', 'MěÚ', 'MÚ', 'KÚ', 'ML', 'KK', 'ČR', 'EU', 'OSN', 'MMR', 'MPO', 'MŽP', 'MV', 'MF', 'MK', 'MŠMT', 'MZd',
    'HZS', 'PČR', 'MP', 'ŘSD', 'SŽ', 'SŽDC', 'ČD', 'ČEZ', 'ČSÚ', 'ČSOB', 'KB', 'ÚZSVM', 'SFŽP', 'SFDI', 'IROP', 'NPO',
    'OPŽP', 'ÚOHS', 'NKÚ', 'ČOI', 'KHS', 'SÚS',
    // školy a organizace
    'ZŠ', 'MŠ', 'ZUŠ', 'DDM', 'SŠ', 'SOŠ', 'SOU', 'VOŠ', 'VŠ', 'TJ', 'FK', 'HC', 'SK', 'HK', 'ŠK', 'TDS', 'DPS',
    // pojmy
    'DPH', 'IČO', 'IČ', 'DIČ', 'UNESCO', 'OSVČ', 'ČOV', 'ÚP', 'ÚSES', 'BOZP', 'TDI', 'GDPR', 'ICT', 'IT', 'LED', 'WC',
    'MHD', 'CNG', 'PD', 'DSP', 'DUR', 'DSŘ', 'DPZ', 'OZV', 'RUD', 'CZ', 'SO', 'VO', 'VZ', 'VZMR', 'PPP', 'EIA', 'PENB',
    'ÚSC', 'PO', 'OPS', 'DSO', 'SVJ', 'ČSSD', 'ODS', 'KSČM', 'ANO', 'TOP', 'STAN', 'SPD', 'KDU', 'ČSL',
    // zkratky s tečkami, které se píšou malými písmeny
    's.r.o.', 'spol.', 'a.s.', 'o.p.s.', 'z.s.', 'z.ú.', 'v.o.s.', 's.p.', 'k.s.', 'p.o.', 'o.s.',
    'č.p.', 'č.ev.', 'č.', 'k.ú.', 'p.č.', 'parc.', 'ul.', 'st.', 'Sb.', 'odst.', 'písm.', 'tzv.', 'resp.', 'např.',
  ].map((z) => [z.toLocaleUpperCase('cs'), z]),
);

/** Slova bez samohlásky, která nejsou zkratka (slabikotvorné r, l). */
const SLOVA_BEZ_SAMOHLASKY = new Set(['trh', 'vrch', 'krk', 'vlk', 'prst', 'smrk', 'srp', 'čtvrť', 'hrb', 'mlž', 'vlny']);

const RIMSKA = /^(?=[MDCLXVI])M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;

/*
 * Vlastní jména. Každá položka je vzor (malými písmeny, se skloňovanou
 * koncovkou přes \p{L}*) a maska: které slovo vzoru dostane velké písmeno.
 * Vzory jsou ze dat: názvy obcí a částí města, ulice z adres, prameny.
 */
const JMENA: [string, boolean[]][] = [
  ['mariánsk\\p{L}* lázn\\p{L}*', [true, true]],
  ['karlovarsk\\p{L}* kraj\\p{L}*', [true, false]],
  ['plzeňsk\\p{L}* kraj\\p{L}*', [true, false]],
  ['karlov[ýy]\\p{L}* var\\p{L}*', [true, true]],
  ['česk\\p{L}* republik\\p{L}*', [true, false]],
  ['evropsk\\p{L}* uni\\p{L}*', [true, false]],
  ['lázn\\p{L}* kynžvart\\p{L}*', [true, true]],
  ['velk\\p{L}* hleďseb\\p{L}*', [true, true]],
  ['tř(?:i|ech|em|emi) seker\\p{L}*', [true, true]],
  ['vysok\\p{L}* sedlišt\\p{L}*', [true, true]],
  ['slavkovsk\\p{L}* les\\p{L}*', [true, false]],
  ['západočesk\\p{L}* symfonick\\p{L}* orchestr\\p{L}*', [true, false, false]],
  ['nov\\p{L}* lázn\\p{L}*', [true, true]],
  ['goethov\\p{L}* náměst\\p{L}*', [true, false]],
  ['nádražn\\p{L}* náměst\\p{L}*', [true, false]],
  ['mírov\\p{L}* náměst\\p{L}*', [true, false]],
  ['hlavn\\p{L}* tříd\\p{L}*', [true, false]],
  ['tříd\\p{L}* vítězství', [false, true]],
  ['ferdinandov\\p{L}* pramen\\p{L}*', [true, false]],
  ['rudolfov\\p{L}* pramen\\p{L}*', [true, false]],
  ['karolinin\\p{L}* pramen\\p{L}*', [true, false]],
  ['ambrožov\\p{L}* pramen\\p{L}*', [true, false]],
  ['křížov\\p{L}* pramen\\p{L}*', [true, false]],
  ['lesn\\p{L}* pramen\\p{L}*', [true, false]],
  ['na průhonu', [true, true]],
  ['na voře dole', [true, true, false]],
  ['u ploché dráhy', [true, true, false]],
  ['boženy němcové', [true, true]],
  ['franze kafky', [true, true]],
  ['ve vilkách', [true, true]],
  // jednoslovné: části města, okolní obce, ulice pojmenované po lidech
  ['úšovic\\p{L}*', [true]],
  ['hamrník\\p{L}*', [true]],
  ['chotěnov\\p{L}*', [true]],
  ['kladsk[áéou]', [true]],
  ['drmoul\\p{L}*', [true]],
  ['cheb(?:u|em)?', [true]],
  ['plzeň', [true]],
  ['plzn[ěi]', [true]],
  ['praha', [true]],
  ['praze', [true]],
  ['palackého', [true]],
  ['husov[aěou]', [true]],
  ['hroznatov\\p{L}*', [true]],
  ['ladov[aěou]', [true]],
  ['zeyerov[aěou]', [true]],
  ['dobrovského', [true]],
  ['skalníkov[aěou]', [true]],
  ['kollárov[aěou]', [true]],
  ['čapkov[aěou]', [true]],
  ['třebízského', [true]],
  ['tyršov[aěou]', [true]],
  ['janáčkov[aěou]', [true]],
  ['kubelíkov[aěou]', [true]],
  ['komenského', [true]],
  ['jiráskov[aěou]', [true]],
  ['mánesov[aěou]', [true]],
  ['křižíkov[aěou]', [true]],
  ['ibsenov[aěou]', [true]],
  ['anglick[áéou]', [true]],
  ['f\\. chopina', [true, true]],
  ['chopinov[aěou]', [true]],
  ['libušin[aěou]', [true]],
  ['dyleňsk\\p{L}*', [true]],
  ['goeth\\p{L}*', [true]],
];

const VZORY_JMEN: [RegExp, boolean[]][] = JMENA.map(([vzor, maska]) => [
  new RegExp(`(?<![\\p{L}\\p{N}])${vzor}(?![\\p{L}\\p{N}])`, 'giu'),
  maska,
]);

function velkePrvni(s: string): string {
  const i = s.search(PISMENO);
  if (i < 0) return s;
  return s.slice(0, i) + s[i].toLocaleUpperCase('cs') + s.slice(i + 1);
}

/** Je text psaný celý verzálkami? Malé zkratky („s.r.o.“) se nepočítají. */
export function jeVerzalkami(text: string): boolean {
  let velka = 0;
  let mala = 0;
  for (const slovo of text.split(/\s+/)) {
    const jadro = slovo.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}.]+$/gu, '');
    if (ZKRATKY.has(jadro.toLocaleUpperCase('cs')) && jadro !== jadro.toLocaleUpperCase('cs')) continue;
    for (const z of jadro) {
      if (/\p{Lu}/u.test(z)) velka++;
      else if (/\p{Ll}/u.test(z)) mala++;
    }
  }
  return velka >= 3 && velka / (velka + mala) >= 0.85;
}

/** Za těmito zkratkami následuje jméno klubu nebo spolku: „TJ Lokomotiva“. */
const PRED_JMENEM = new Set(['TJ', 'FK', 'HC', 'SK', 'HK', 'ŠK']);

function prevedSlovo(slovo: string, predchozi: string | null): string {
  // Okolní interpunkce: závorky, uvozovky, čárky. Tečka na konci patří ke zkratce.
  const m = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}.]*)$/su.exec(slovo);
  if (!m) return slovo;
  const [, pred, jadro, za] = m;
  if (!jadro) return slovo;

  const klic = jadro.toLocaleUpperCase('cs');
  const zkratka = ZKRATKY.get(klic) ?? ZKRATKY.get(klic.replace(/\.$/, ''));
  if (zkratka) return pred + (ZKRATKY.has(klic) ? zkratka : zkratka + '.') + za;

  // Číslo nebo kód s číslicí (SO 01, A1, 2026) se nemění.
  if (/\p{N}/u.test(jadro)) return slovo;

  const pismena = jadro.replace(/[^\p{L}]/gu, '');
  if (!pismena) return slovo;

  // Římské číslice: dvě a více písmen, nebo jedno s tečkou („I. etapa“).
  if (RIMSKA.test(pismena) && (pismena.length >= 2 || jadro.endsWith('.'))) {
    // „V“, „I“ samotné bez tečky jsou předložky a spojky.
    return slovo;
  }

  // Zkratka v závorce: (TDS), (ZUŠ).
  if (pred.includes('(') && za.includes(')') && pismena.length <= 6) return slovo;

  // Slovo bez samohlásky je zkratka (ČSÚ, TDS) — kromě pár skutečných slov.
  const male = jadro.toLocaleLowerCase('cs');
  if (pismena.length >= 2 && !SAMOHLASKY.test(pismena) && !SLOVA_BEZ_SAMOHLASKY.has(male.replace(/\.$/, ''))) {
    return slovo;
  }

  const jePoKlubu = predchozi !== null && PRED_JMENEM.has(predchozi.replace(/[^\p{L}]/gu, ''));
  return pred + (jePoKlubu ? velkePrvni(male) : male) + za;
}

/**
 * Název psaný CELÝ VERZÁLKAMI převede na běžný zápis: první písmeno velké,
 * zbytek malý, zkratky a vlastní jména zůstanou. Smíšený text vrátí beze změny.
 *
 *   bezVerzalek('TECHNICKÝ A DOPRAVNÍ SERVIS, s.r.o. (TDS)')
 *     → 'Technický a dopravní servis, s.r.o. (TDS)'
 *   bezVerzalek('ZÁPADOČESKÝ SYMFONICKÝ ORCHESTR MARIÁNSKÉ LÁZNĚ, o.p.s.')
 *     → 'Západočeský symfonický orchestr Mariánské Lázně, o.p.s.'
 */
export function bezVerzalek(nazev: string | null | undefined): string {
  if (!nazev) return '';
  const vstup = nazev.normalize('NFC');
  if (!jeVerzalkami(vstup)) return vstup;

  const slova = vstup.split(/(\s+)/);
  let predchozi: string | null = null;
  let vysledek = slova
    .map((s) => {
      if (/^\s+$/.test(s) || s === '') return s;
      const novy = prevedSlovo(s, predchozi);
      predchozi = s;
      return novy;
    })
    .join('');

  for (const [vzor, maska] of VZORY_JMEN) {
    vysledek = vysledek.replace(vzor, (shoda) => {
      let i = 0;
      return shoda
        .split(/(\s+)/)
        .map((cast) => {
          if (/^\s*$/.test(cast)) return cast;
          const velke = maska[i++] ?? false;
          return velke ? velkePrvni(cast) : cast;
        })
        .join('');
    });
  }

  // Velké písmeno na začátku, po otevírací uvozovce a po konci věty.
  vysledek = velkePrvni(vysledek);
  vysledek = vysledek.replace(/([„"“‚'])(\p{Ll})/gu, (_, u: string, p: string) => u + p.toLocaleUpperCase('cs'));
  vysledek = vysledek.replace(
    /(?<![\p{L}.])(\p{L}{3,})\.(\s+)(\p{Ll})/gu,
    (cele: string, slovo: string, mezera: string, p: string) =>
      ZKRATKY.has(`${slovo}.`.toLocaleUpperCase('cs')) ? cele : `${slovo}.${mezera}${p.toLocaleUpperCase('cs')}`,
  );
  return vysledek;
}
