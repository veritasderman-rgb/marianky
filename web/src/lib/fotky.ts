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
 *   · jen fotky s jasnou licencí: vlastní fotky redakce (autor „Redakce“)
 *     nebo Wikimedia Commons pod CC BY či CC BY-SA. Firemní ani převzaté
 *     fotky bez licence sem nepatří;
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
import r_zimaKolonadaVanoce from '../assets/fotky/redakce-zima-kolonada-vanoce.jpg';
import r_zimaPavilon from '../assets/fotky/redakce-zima-pavilon.jpg';
import r_vanocniStrom from '../assets/fotky/redakce-vanocni-strom.jpg';
import r_fontanaVanoce from '../assets/fotky/redakce-fontana-vanoce.jpg';
import r_promenadaZima from '../assets/fotky/redakce-promenada-zima.jpg';
import r_ferdinandZima from '../assets/fotky/redakce-ferdinand-zima.jpg';
import r_fontanaPodzim from '../assets/fotky/redakce-fontana-podzim.jpg';
import r_krizovyPodzim from '../assets/fotky/redakce-krizovy-podzim.jpg';
import r_krizovySchody from '../assets/fotky/redakce-krizovy-schody.jpg';
import r_parkLeto from '../assets/fotky/redakce-park-leto.jpg';
import r_fontanaNoc from '../assets/fotky/redakce-fontana-noc.jpg';
import r_kolonadaInterier from '../assets/fotky/redakce-kolonada-interier.jpg';
import r_kolonadaJaro from '../assets/fotky/redakce-kolonada-jaro.jpg';
import r_ferdinandJaro from '../assets/fotky/redakce-ferdinand-jaro.jpg';
import r_stadion from '../assets/fotky/redakce-stadion.jpg';
import r_hriste from '../assets/fotky/redakce-hriste.jpg';
import r_tunPark from '../assets/fotky/redakce-tun-park.jpg';
import r_krokusy from '../assets/fotky/redakce-krokusy.jpg';
import r_ulice from '../assets/fotky/redakce-ulice.jpg';
import r_jezirko from '../assets/fotky/redakce-jezirko.jpg';
import r_stanky from '../assets/fotky/redakce-stanky.jpg';

export interface Fotka {
  id: string;
  src: ImageMetadata;
  /** Co je na fotce vidět — pro čtečky a pro případ, že se obrázek nenačte. */
  alt: string;
  /** Krátký popisek místa, tiskne se pod fotkou. */
  misto: string;
  /** Autor tak, jak ho uvádí stránka souboru na Wikimedia Commons. */
  autor: string;
  /** Licence, pod kterou autor fotku uvolnil. „Redakce“ = vlastní fotka redakce. */
  licence: 'CC BY 4.0' | 'CC BY-SA 4.0' | 'CC BY-SA 3.0' | 'Redakce';
  /** Název souboru na Wikimedia Commons — z něj se skládá odkaz na originál. U vlastních fotek chybí. */
  soubor?: string;
  /** Rok pořízení. */
  rok: number;
  /** Kterou část snímku držet při ořezu (CSS `object-position`). */
  teziste?: string;
}

const ADRESY_LICENCI: Record<Exclude<Fotka['licence'], 'Redakce'>, string> = {
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/deed.cs',
  'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/deed.cs',
  'CC BY-SA 3.0': 'https://creativecommons.org/licenses/by-sa/3.0/deed.cs',
};

export const adresaLicence = (f: Fotka): string | null => (f.licence === 'Redakce' ? null : ADRESY_LICENCI[f.licence]);
export const adresaOriginalu = (f: Fotka): string | null =>
  f.soubor ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(f.soubor.replace(/ /g, '_'))}` : null;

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
  zimaKolonadaVanoce: {
    id: 'zimaKolonadaVanoce',
    src: r_zimaKolonadaVanoce,
    alt: 'Hlavní kolonáda v zimě se sněhem a rozsvíceným vánočním stromem',
    misto: 'Hlavní kolonáda v zimě',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2017,
    teziste: '50% 55%',
  },
  zimaPavilon: {
    id: 'zimaPavilon',
    src: r_zimaPavilon,
    alt: 'Žlutý pavilon Hlavní kolonády, zasněžený park a modrá obloha s mraky',
    misto: 'Hlavní kolonáda v zimě',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2017,
  },
  vanocniStrom: {
    id: 'vanocniStrom',
    src: r_vanocniStrom,
    alt: 'Modře nasvícený vánoční strom u kolonády, ve stromech zlaté světelné řetězy',
    misto: 'Vánoční strom u Hlavní kolonády',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2017,
  },
  fontanaVanoce: {
    id: 'fontanaVanoce',
    src: r_fontanaVanoce,
    alt: 'Zpívající fontána v noci s vánočním osvětlením, za ní Hlavní kolonáda',
    misto: 'Zpívající fontána o Vánocích',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2017,
  },
  promenadaZima: {
    id: 'promenadaZima',
    src: r_promenadaZima,
    alt: 'Zasněžená promenáda s lampami a lavičkami za soumraku',
    misto: 'Lázeňský park v zimě',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2017,
  },
  ferdinandZima: {
    id: 'ferdinandZima',
    src: r_ferdinandZima,
    alt: 'Žlutá kolonáda Ferdinandova pramene ve sněhu za slunečného dne',
    misto: 'Kolonáda Ferdinandova pramene v zimě',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2017,
  },
  fontanaPodzim: {
    id: 'fontanaPodzim',
    src: r_fontanaPodzim,
    alt: 'Zpívající fontána a žlutý pavilon Hlavní kolonády, podzimní stromy a modrá obloha',
    misto: 'Zpívající fontána a Hlavní kolonáda',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2015,
  },
  krizovyPodzim: {
    id: 'krizovyPodzim',
    src: r_krizovyPodzim,
    alt: 'Pavilon Křížového pramene mezi podzimními stromy, lidé na schodech',
    misto: 'Křížový pramen na podzim',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2015,
  },
  krizovySchody: {
    id: 'krizovySchody',
    src: r_krizovySchody,
    alt: 'Schodiště ke Křížovému prameni se záhony v létě',
    misto: 'Schodiště ke Křížovému prameni',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2017,
  },
  parkLeto: {
    id: 'parkLeto',
    src: r_parkLeto,
    alt: 'Lázeňský park s cestami a záhony pod letní oblohou',
    misto: 'Lázeňský park v létě',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2017,
  },
  fontanaNoc: {
    id: 'fontanaNoc',
    src: r_fontanaNoc,
    alt: 'Zpívající fontána v noci, nasvícené vodotrysky',
    misto: 'Zpívající fontána v noci',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2019,
  },
  kolonadaInterier: {
    id: 'kolonadaInterier',
    src: r_kolonadaInterier,
    alt: 'Dlouhá chodba Hlavní kolonády s litinovými oblouky a odrazy na podlaze',
    misto: 'Interiér Hlavní kolonády',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2020,
  },
  kolonadaJaro: {
    id: 'kolonadaJaro',
    src: r_kolonadaJaro,
    alt: 'Litinová Hlavní kolonáda zvenku, prázdné prostranství a modrá obloha',
    misto: 'Hlavní kolonáda zjara',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2020,
  },
  ferdinandJaro: {
    id: 'ferdinandJaro',
    src: r_ferdinandJaro,
    alt: 'Žlutá klasicistní kolonáda Ferdinandova pramene s pavilonem, trávník v předjaří',
    misto: 'Kolonáda Ferdinandova pramene',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2020,
  },
  stadion: {
    id: 'stadion',
    src: r_stadion,
    alt: 'Atletický ovál s trávníkem, za ním domy',
    misto: 'Sportovní areál',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2020,
  },
  hriste: {
    id: 'hriste',
    src: r_hriste,
    alt: 'Dětské hřiště v parku s dřevěnými prvky a pískovištěm',
    misto: 'Dětské hřiště v parku',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2020,
  },
  tunPark: {
    id: 'tunPark',
    src: r_tunPark,
    alt: 'Rybníček v parku s dřevěnými kůly a lávkou, ve vodě se zrcadlí stromy',
    misto: 'Rybníček v parku',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2020,
  },
  krokusy: {
    id: 'krokusy',
    src: r_krokusy,
    alt: 'Fialové krokusy na záhonu v lázeňském parku',
    misto: 'Krokusy v lázeňském parku',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2020,
  },
  ulice: {
    id: 'ulice',
    src: r_ulice,
    alt: 'Prázdná ulice a chodník v ranním světle',
    misto: 'Ulice v centru',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2020,
  },
  jezirko: {
    id: 'jezirko',
    src: r_jezirko,
    alt: 'Vypuštěné jezírko v lázeňském parku',
    misto: 'Jezírko v parku při údržbě',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2020,
  },
  stanky: {
    id: 'stanky',
    src: r_stanky,
    alt: 'Dlážděná cesta se stánky v protisvětle',
    misto: 'Stánky v parku',
    autor: 'Redakce',
    licence: 'Redakce',
    rok: 2020,
  },
} satisfies Record<string, Fotka>;

export type IdFotky = keyof typeof FOTKY;

export const VSECHNY_FOTKY: Fotka[] = Object.values(FOTKY);

/** Řádek pod fotkou: místo, autor a licence. */
export function popisekFotky(f: Fotka, ilustracni = false): string {
  const licence = f.licence === 'Redakce' ? '' : `, ${f.licence}`;
  return `${ilustracni ? 'Ilustrační foto: ' : ''}${f.misto} · foto ${f.autor}${licence}`;
}

/* ── Fotka ke zprávě ────────────────────────────────────────────────────
   Zpráva vlastní fotku nemá (vzniká z dokumentů). Dostane ilustrační snímek
   města: podle tématu tam, kde to dává smysl, jinak podle svého `id` —
   vždycky stejný, aby se při každém buildu nestřídal. */

const PODLE_TEMATU: Record<string, IdFotky> = {
  zelen: 'tunPark',
  'zivotni-prostredi': 'krokusy',
  sport: 'stadion',
  lazenstvi: 'krizovyPodzim',
  'cestovni-ruch': 'fontanaPodzim',
  kultura: 'kolonadaInterier',
  pamatky: 'ferdinandJaro',
  unesco: 'kolonadaJaro',
  doprava: 'ulice',
  parkovani: 'ulice',
  skolstvi: 'hriste',
  socialni: 'parkLeto',
  investice: 'jezirko',
  'verejna-zakazka': 'jezirko',
};

/* Snímek z úvodní fotky (`kolonada`) tu schválně není — neopakuje se. */
const STRIDANI: IdFotky[] = ['karolina', 'ferdinandJaro', 'krizovySchody', 'parkLeto', 'fontanaPodzim', 'zimaPavilon', 'kolonadaJaro', 'kasna'];

export function fotkaProZpravu(id: string, temata: string[] = []): Fotka {
  for (const t of temata) {
    const f = PODLE_TEMATU[t];
    if (f) return FOTKY[f];
  }
  let h = 0;
  for (const z of id) h = (h * 31 + z.charCodeAt(0)) >>> 0;
  return FOTKY[STRIDANI[h % STRIDANI.length]];
}
