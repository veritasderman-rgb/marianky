/**
 * Fotografie města — jediné místo, kde je napsané, co na které fotce je
 * a čí je.
 *
 * PROČ REJSTŘÍK, A NE OBRÁZKY ROZTROUŠENÉ PO STRÁNKÁCH
 * Fotka bez popisku a autora je na zpravodajském webu chyba. Když jsou
 * údaje u souboru jen jednou, nemůže se stát, že stejná fotka ponese na
 * dvou stránkách dva různé popisky — a stránka „Zdroje“ z téhož rejstříku
 * vypíše úplný seznam.
 *
 * PRAVIDLA (web/DESIGN.md §3.8)
 *   · jen skutečné fotografie skutečných míst v Mariánských Lázních;
 *     žádné fotobankové ilustrace „radnice obecně“, nic generovaného;
 *   · jen fotky s jasnou licencí: Wikimedia Commons, CC BY nebo CC BY-SA.
 *     Firemní ani převzaté fotky bez licence sem nepatří;
 *   · každá fotka má pod sebou místo, autora a licenci a na stránce
 *     „Zdroje" odkaz na originál — to licence vyžaduje;
 *   · u zprávy je fotka ILUSTRAČNÍ a je to u ní napsané — zprávy vznikají
 *     z dokumentů, ne z reportáže, a fotka nesmí předstírat opak.
 */
import type { ImageMetadata } from 'astro';
import fontana from '../assets/fotky/fontana.jpg';
import kolonada from '../assets/fotky/kolonada.jpg';
import detail from '../assets/fotky/kolonada-detail.jpg';
import ferdinand from '../assets/fotky/ferdinand.jpg';
import karolina from '../assets/fotky/karolina.jpg';
import park from '../assets/fotky/park.jpg';
import kasna from '../assets/fotky/kasna.jpg';
import sport from '../assets/fotky/sport.jpg';

export interface Fotka {
  id: string;
  src: ImageMetadata;
  /** Co je na fotce vidět — pro čtečky a pro případ, že se obrázek nenačte. */
  alt: string;
  /** Krátký popisek místa, tiskne se pod fotkou. */
  misto: string;
  /** Autor tak, jak ho uvádí stránka souboru na Wikimedia Commons. */
  autor: string;
  /** Licence, pod kterou autor fotku uvolnil. */
  licence: 'CC BY 4.0' | 'CC BY-SA 4.0' | 'CC BY-SA 3.0';
  /** Název souboru na Wikimedia Commons — z něj se skládá odkaz na originál. */
  soubor: string;
  /** Rok pořízení. */
  rok: number;
  /** Kterou část snímku držet při ořezu (CSS `object-position`). */
  teziste?: string;
}

const ADRESY_LICENCI: Record<Fotka['licence'], string> = {
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/deed.cs',
  'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/deed.cs',
  'CC BY-SA 3.0': 'https://creativecommons.org/licenses/by-sa/3.0/deed.cs',
};

export const adresaLicence = (f: Fotka): string => ADRESY_LICENCI[f.licence];
export const adresaOriginalu = (f: Fotka): string =>
  `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(f.soubor.replace(/ /g, '_'))}`;

/* Všechny snímky jsou z Wikimedia Commons, zmenšené na šířku 1 600 px
   a na webu ořezané na jednotné poměry stran. Jinak se do nich nezasahuje. */
export const FOTKY = {
  fontana: {
    id: 'fontana',
    src: fontana,
    alt: 'Zpívající fontána s kovovými koulemi, za ní žluté průčelí Hlavní kolonády a pavilon Křížového pramene',
    misto: 'Zpívající fontána a Hlavní kolonáda',
    autor: 'Gerd Eichmann',
    licence: 'CC BY 4.0',
    soubor: 'Marienbad-Kolonnaden-218-2014-gje.jpg',
    rok: 2014,
    teziste: '50% 45%',
  },
  kolonada: {
    id: 'kolonada',
    src: kolonada,
    alt: 'Lidé na promenádě u Zpívající fontány před Hlavní kolonádou',
    misto: 'Promenáda u Hlavní kolonády',
    autor: 'Tadeáš Bednarz',
    licence: 'CC BY-SA 4.0',
    soubor: 'Mariánské Lázně, kolonáda Maxima Gorkého 2020.jpg',
    rok: 2020,
    teziste: '50% 62%',
  },
  detail: {
    id: 'detail',
    src: detail,
    alt: 'Litinová arkáda Hlavní kolonády zblízka: oblouková okna, sloupy a zdobené průčelí',
    misto: 'Litinová arkáda Hlavní kolonády',
    autor: 'Gerd Eichmann',
    licence: 'CC BY 4.0',
    soubor: 'Marienbad-Kolonnaden-206-2014-gje.jpg',
    rok: 2014,
    teziste: '50% 40%',
  },
  ferdinand: {
    id: 'ferdinand',
    src: ferdinand,
    alt: 'Klasicistní kolonáda Ferdinandova pramene s kruhovým pavilonem, před ní trávník s květinovým záhonem',
    misto: 'Kolonáda Ferdinandova pramene',
    autor: 'Pavel Hanzlík',
    licence: 'CC BY-SA 3.0',
    soubor: 'Ferdinandův Pramen 01.JPG',
    rok: 2012,
  },
  karolina: {
    id: 'karolina',
    src: karolina,
    alt: 'Bílý kruhový pavilon Karolinina pramene s měděnou kupolí, na lavičce před ním sedí lidé',
    misto: 'Kolonáda Karolinina a Rudolfova pramene',
    autor: 'Lubor Ferenc',
    licence: 'CC BY 4.0',
    soubor: 'Mariánské Lázně kolonáda Karolinina a Rudolfova pramene červenec 2026 (1).jpg',
    rok: 2026,
  },
  park: {
    id: 'park',
    src: park,
    alt: 'Potok v kamenném korytě mezi stromy a keři v lázeňském parku',
    misto: 'Lázeňský park',
    autor: 'KKDAII',
    licence: 'CC BY-SA 4.0',
    soubor: 'Mariánské Lázně, park 05.jpg',
    rok: 2020,
  },
  kasna: {
    id: 'kasna',
    src: kasna,
    alt: 'Kamenná kašna pod vzrostlými stromy v parku u Hlavní třídy',
    misto: 'Kašna v parku u Hlavní třídy',
    autor: 'KKDAII',
    licence: 'CC BY-SA 4.0',
    soubor: 'Mariánské Lázně, Hlavní třída, fontána.jpg',
    rok: 2020,
  },
  sport: {
    id: 'sport',
    src: sport,
    alt: 'Prosklená budova městského plaveckého bazénu ve svahu',
    misto: 'Plavecký bazén',
    autor: 'Vlasta Fišrová',
    licence: 'CC BY-SA 4.0',
    soubor: 'Mariánské Lázně - 2016 01.jpg',
    rok: 2016,
  },
} satisfies Record<string, Fotka>;

export type IdFotky = keyof typeof FOTKY;

export const VSECHNY_FOTKY: Fotka[] = Object.values(FOTKY);

/** Řádek pod fotkou: místo, autor a licence. */
export function popisekFotky(f: Fotka, ilustracni = false): string {
  return `${ilustracni ? 'Ilustrační foto: ' : ''}${f.misto} · foto ${f.autor}, ${f.licence}`;
}

/* ── Fotka ke zprávě ────────────────────────────────────────────────────
   Zpráva vlastní fotku nemá (vzniká z dokumentů). Dostane ilustrační snímek
   města: podle tématu tam, kde to dává smysl, jinak podle svého `id` —
   vždycky stejný, aby se při každém buildu nestřídal. */

const PODLE_TEMATU: Record<string, IdFotky> = {
  zelen: 'park',
  'zivotni-prostredi': 'park',
  sport: 'sport',
  lazenstvi: 'karolina',
  'cestovni-ruch': 'fontana',
  kultura: 'fontana',
  pamatky: 'ferdinand',
  unesco: 'ferdinand',
};

/* Snímek z úvodní fotky (`kolonada`) tu schválně není — neopakuje se. */
const STRIDANI: IdFotky[] = ['karolina', 'ferdinand', 'kasna', 'park', 'fontana'];

export function fotkaProZpravu(id: string, temata: string[] = []): Fotka {
  for (const t of temata) {
    const f = PODLE_TEMATU[t];
    if (f) return FOTKY[f];
  }
  let h = 0;
  for (const z of id) h = (h * 31 + z.charCodeAt(0)) >>> 0;
  return FOTKY[STRIDANI[h % STRIDANI.length]];
}
