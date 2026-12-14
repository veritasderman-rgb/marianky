/**
 * Pomocníci pro vyhledávače a AI vyhledávače: popisy stránek, absolutní
 * adresy a strukturovaná data (JSON-LD).
 *
 * ADRESA WEBU je na jednom místě: `config/zpravy.json`, pole `web`.
 * Odtud ji čte `astro.config.mjs` jako `site` a Astro ji dává sem přes
 * `import.meta.env.SITE`. Nikde jinde ve webu ji nepište natvrdo.
 *
 * Pravidlo pro texty: popis stránky se skládá z dat, která stránka ukazuje
 * (počet, datum, jméno). Žádné číslo se tu nevymýšlí.
 */

export const NAZEV_WEBU = 'Naše Mariánky v přehledech';

/** Výchozí popis, když ho stránka nepředá. Lepší obecný než prázdný. */
export const POPIS_WEBU =
  'Usnesení, hlasování, smlouvy a rozpočet Mariánských Lázní na jednom místě. ' +
  'U každého čísla je odkaz na veřejný zdroj.';

/**
 * Jak obsah webu vzniká. Jedna formulace pro patičku, „O přehledu“
 * i „Zdroje“, ať si texty neodporují. Musí sedět s tím, co o sobě říkají
 * zprávy (`pages/zpravy/`): texty zpráv píše jazykový model a čísla v nich
 * se před vydáním porovnávají s podkladem.
 */
export const JAK_VZNIKA_OBSAH =
  'Data sbírá program z veřejných zdrojů. Krátké zprávy z nich píše jazykový model ' +
  'a každé číslo v nich před vydáním strojově porovnáme s podkladem. ' +
  'Přehledy, tabulky a grafy jsou přímo z dat. ' +
  'Výjimkou je vysvědčení koalice, to hodnotíme ručně.';

/**
 * Licence, pod kterou dáváme dál vlastní přehledy a tabulky (ne fotky a mapové
 * podklady, ty mají licenci uvedenou u sebe). Jde do JSON-LD datových stránek
 * (`license`) a na stránku „Zdroje“. Jediné místo, kde licence žije.
 */
export const LICENCE_DAT = {
  nazev: 'CC BY 4.0',
  url: 'https://creativecommons.org/licenses/by/4.0/',
};

/** Tým, který web dělá. Jde do JSON-LD jako vydavatel. */
export const VYDAVATEL = { nazev: 'Za lepší Mariánské Lázně', url: 'https://lepsiml.cz' };

/**
 * FB stránka, která k webu patří (sdílí s ním značku ML!). Jediné místo, kde
 * adresa žije — hlavička, patička, pás „Sledujte nás“, feed i JSON-LD
 * (`sameAs`) ji berou odsud. Až stránka dostane vlastní uživatelské jméno,
 * stačí ho přepsat tady.
 */
export const FACEBOOK_STRANKA = {
  nazev: 'Mariánky – víte, co se děje',
  url: 'https://www.facebook.com/profile.php?id=61597387016571',
};

/** Kořen webu, např. `https://zpravy.lepsiml.cz`. Bez lomítka na konci. */
export const ADRESA_WEBU: string = String(import.meta.env.SITE ?? '').replace(/\/+$/, '');

/**
 * Absolutní adresa stránky v kanonickém tvaru: bez query a hashe, bez lomítka
 * na konci (Vercel má `trailingSlash: false`, `/zpravy/` přesměruje na
 * `/zpravy`). Kořen je `https://…/`.
 *
 *   absolutniUrl('/penize/')        → 'https://zpravy.lepsiml.cz/penize'
 *   absolutniUrl('/hledat?q=x')     → 'https://zpravy.lepsiml.cz/hledat'
 *   absolutniUrl('https://jinde/')  → 'https://jinde/' (cizí adresa beze změny)
 */
export function absolutniUrl(cesta: string = '/'): string {
  if (/^https?:\/\//i.test(cesta)) return cesta;
  const u = new URL(cesta || '/', `${ADRESA_WEBU}/`);
  u.search = '';
  u.hash = '';
  u.pathname = u.pathname.replace(/\/index\.html$/, '/').replace(/(.)\/+$/, '$1');
  return u.href;
}

const ENTITY: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
};

/**
 * Text pro `<meta name="description">`: bez HTML, jedna mezera mezi slovy,
 * nejvýš `max` znaků. Ořezává se na celé slovo a přidá se „…“.
 *
 *   popisZDat(`Rada schválila ${cislo(n)} usnesení…`)  → do 155 znaků
 */
export function popisZDat(text: string | null | undefined, max = 155): string {
  if (!text) return '';
  let t = text
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (cele, k: string) => {
      if (k[0] === '#') {
        const kod = k[1] === 'x' || k[1] === 'X' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
        return Number.isFinite(kod) ? String.fromCodePoint(kod) : cele;
      }
      return ENTITY[k.toLowerCase()] ?? cele;
    })
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length <= max) return t;
  // Nejdřív celé věty, které se vejdou. Uprostřed věty se nesekává.
  let konecVety = 0;
  for (const m of t.matchAll(/[.!?…](?=\s+["„(]?[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ])/g)) {
    const kde = (m.index ?? 0) + 1;
    if (kde > max) break;
    if (m[0] === '.' && jeZkratka(t.slice(0, kde - 1))) continue;
    konecVety = kde;
  }
  if (konecVety > 0) return t.slice(0, konecVety).trim();
  // Nevejde se ani první věta: zkrátit na celé slovo a přidat „…“.
  t = t.slice(0, max - 1);
  const mezera = t.lastIndexOf(' ');
  if (mezera > 0) t = t.slice(0, mezera);
  return t.replace(/[\s,;:–—-]+$/, '') + '…';
}

/** Zkratky, za kterými tečka nekončí větu („6,4 mil. Kč“, „F. Chopina“, „s.r.o.“). */
const ZKRATKY = new Set(['mil', 'mld', 'tis', 'č', 'čj', 'čp', 'odst', 'písm', 'ul', 'nám', 'tzv', 'tj', 'resp', 'např', 'sv', 'st', 'p', 'pí', 'ing', 'mgr', 'mudr', 'judr', 'bc', 'phdr', 'rndr', 'doc', 'prof']);
function jeZkratka(predTeckou: string): boolean {
  const slovo = predTeckou.match(/(\S+)$/)?.[1] ?? '';
  if (!slovo) return false;
  if (slovo.includes('.')) return true; // s.r.o, a.s, z.s
  if (/^\p{Lu}$/u.test(slovo)) return true; // iniciála jména
  return ZKRATKY.has(slovo.toLowerCase());
}

/* ───────────────────────────────  JSON-LD  ──────────────────────────────── */

export type JsonLd = Record<string, unknown>;

/** Vydavatel webu (schema.org Organization). Je na každé stránce. */
export function jsonLdOrganizace(): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${ADRESA_WEBU}/#organizace`,
    name: NAZEV_WEBU,
    url: absolutniUrl('/'),
    logo: absolutniUrl('/og-obrazek.png'),
    parentOrganization: { '@type': 'Organization', name: VYDAVATEL.nazev, url: VYDAVATEL.url },
    sameAs: [FACEBOOK_STRANKA.url],
  };
}

/** Web s vyhledáváním (schema.org WebSite + SearchAction na `/hledat?q=`). */
export function jsonLdWeb(): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${ADRESA_WEBU}/#web`,
    name: NAZEV_WEBU,
    url: absolutniUrl('/'),
    inLanguage: 'cs',
    description: POPIS_WEBU,
    publisher: { '@id': `${ADRESA_WEBU}/#organizace` },
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${ADRESA_WEBU}/hledat?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
  };
}

export interface Drobek {
  nazev: string;
  /** Cesta na webu. U poslední položky (aktuální stránka) může chybět. */
  cesta?: string;
}

/** Drobečková navigace (schema.org BreadcrumbList). */
export function jsonLdDrobecky(drobecky: Drobek[], aktualniCesta: string): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: drobecky.map((d, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: d.nazev,
      item: absolutniUrl(d.cesta ?? aktualniCesta),
    })),
  };
}

export interface ClanekLd {
  titulek: string;
  popis: string;
  /** Cesta nebo absolutní adresa článku. */
  url: string;
  /** ISO datum a čas vydání. */
  vydano: string;
  /** ISO datum poslední změny. Když chybí, rovná se `vydano`. */
  zmeneno?: string;
  /** Cesta k obrázku. Výchozí je společný náhled webu. */
  obrazek?: string;
}

/** Zpráva (schema.org NewsArticle). */
export function jsonLdClanek({ titulek, popis, url, vydano, zmeneno, obrazek }: ClanekLd): JsonLd {
  const adresa = absolutniUrl(url);
  return {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: titulek.slice(0, 110),
    description: popisZDat(popis, 300),
    url: adresa,
    mainEntityOfPage: { '@type': 'WebPage', '@id': adresa },
    datePublished: vydano,
    dateModified: zmeneno ?? vydano,
    inLanguage: 'cs',
    image: [absolutniUrl(obrazek ?? '/og-obrazek.png')],
    author: { '@id': `${ADRESA_WEBU}/#organizace` },
    publisher: { '@id': `${ADRESA_WEBU}/#organizace` },
  };
}

export interface DatasetLd {
  nazev: string;
  popis: string;
  /** Cesta nebo absolutní adresa stránky s daty. */
  url: string;
  /** Odkud data jsou: název zdroje, nebo `{ nazev, url }`, nebo jejich seznam. */
  zdroj?: string | { nazev: string; url?: string } | (string | { nazev: string; url?: string })[];
  /** K jakému datu data jsou (ISO, `YYYY-MM-DD`). */
  stavK?: string | null;
  /** Klíčová slova (témata). */
  klicovaSlova?: string[];
}

/** Datová stránka (schema.org Dataset). */
export function jsonLdDataset({ nazev, popis, url, zdroj, stavK, klicovaSlova }: DatasetLd): JsonLd {
  const zdroje = (Array.isArray(zdroj) ? zdroj : zdroj ? [zdroj] : []).map((z) =>
    typeof z === 'string'
      ? { '@type': 'CreativeWork', name: z }
      : { '@type': 'CreativeWork', name: z.nazev, ...(z.url ? { url: z.url } : {}) },
  );
  return {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: nazev,
    description: popisZDat(popis, 5000),
    url: absolutniUrl(url),
    inLanguage: 'cs',
    isAccessibleForFree: true,
    license: LICENCE_DAT.url,
    creator: { '@id': `${ADRESA_WEBU}/#organizace` },
    spatialCoverage: { '@type': 'Place', name: 'Mariánské Lázně' },
    ...(stavK ? { dateModified: stavK } : {}),
    ...(zdroje.length ? { isBasedOn: zdroje } : {}),
    ...(klicovaSlova?.length ? { keywords: klicovaSlova } : {}),
  };
}

/**
 * JSON k vložení do `<script type="application/ld+json">`. Escapuje `<`,
 * aby text z dat nemohl ukončit značku `</script>`.
 */
export function jsonLdText(data: JsonLd | JsonLd[]): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
