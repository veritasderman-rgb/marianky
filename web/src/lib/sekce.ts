/**
 * Rejstřík sekcí webu — jediné místo, kde je napsané, co web obsahuje.
 *
 * Dřív žil seznam přímo v `layouts/Zaklad.astro`. Když k navigaci přibyl
 * grafický rozcestník, měly by ho dvě kopie a rozešly by se: sekce přidaná
 * do nabídky by na rozcestníku chyběla. Proto je tu.
 *
 * ADRESY SE NEMĚNÍ. Mění se jen to, co je na nich napsané — odkazy, které
 * někdo poslal dál, musí zůstat platné.
 */

export interface Sekce {
  /** Klíč sekce. Shodný s klíčem znaku v `data/znaky/sekce.json`. */
  klic: string;
  cesta: string;
  nazev: string;
  /** Krátký název pro dlaždici na telefonu, kde se dlouhý nevejde. */
  kratce?: string;
  /** Jednou větou, co za odkazem je. */
  popis: string;
  /**
   * Stránka bez vlastních dat (témata, zdroje, o přehledu). Je v nabídce,
   * ale ne na grafickém rozcestníku ani v tabulce stavu sběru, protože
   * nemá znak ani krok běhu, který by ji plnil.
   */
  jenOdkaz?: boolean;
}

export interface SkupinaSekci {
  nazev: string;
  sekce: Sekce[];
  /** Méně výrazná skupina (v hlavičce tlumeně, v patičce na konci). */
  vedlejsi?: boolean;
}

export const SEKCE_UVOD: Sekce = {
  klic: 'vydani',
  cesta: '/',
  nazev: 'Týdenní přehled',
  kratce: 'Přehled',
  popis: 'Úvodní stránka: co se ve městě stalo za poslední týden',
};

/**
 * Zprávy stojí hned za týdenním přehledem: jsou to nejčerstvější obsah na
 * webu (vycházejí několikrát týdně). V nabídce se ukazují, jen když nějaká zpráva
 * vyšla — o tom rozhoduje `Zaklad.astro` přes `nactiZpravy()`.
 */
export const SEKCE_ZPRAVY: Sekce = {
  klic: 'zpravy',
  cesta: '/zpravy',
  nazev: 'Zprávy',
  popis: 'Několikrát týdně krátká zpráva z radnice',
};

export const SEKCE_HLEDAT: Sekce = {
  klic: 'hledat',
  cesta: '/hledat',
  nazev: 'Hledat',
  popis: 'Hledejte jméno, firmu nebo ulici',
};

/* Jednotlivé sekce. Pořadí v nabídce určuje `NABIDKA` níž. */

const S = {
  usneseni: { klic: 'usneseni', cesta: '/usneseni', nazev: 'Usnesení', popis: 'Co rada a zastupitelstvo schválily' },
  hlasovani: { klic: 'hlasovani', cesta: '/hlasovani', nazev: 'Hlasování', popis: 'Kdo jak hlasoval' },
  lide: { klic: 'lide', cesta: '/lide', nazev: 'Lidé', popis: 'Kdo ve městě rozhoduje' },
  komise: { klic: 'komise', cesta: '/komise', nazev: 'Komise a výbory', kratce: 'Komise', popis: 'Kdo v komisích sedí a jak chodí na jednání' },
  vysvedceni: {
    klic: 'vysvedceni',
    cesta: '/vysvedceni',
    nazev: 'Jak koalice plní sliby',
    kratce: 'Vysvědčení',
    popis: 'Co koalice slíbila a co je vidět ve smlouvách',
  },
  slibnik: { klic: 'slibnik', cesta: '/slibnik', nazev: 'Slibník', popis: 'Co si radnice uložila a s jakými termíny' },
  informace: {
    klic: 'informace',
    cesta: '/informace',
    nazev: 'Žádosti o informace',
    kratce: 'Žádosti',
    popis: 'Na co se lidé úřadu ptali a co odpověděl',
  },
  penize: { klic: 'penize', cesta: '/penize', nazev: 'Peníze města', popis: 'Komu město platí a kolik' },
  tisicovka: {
    klic: 'tisicovka',
    cesta: '/tisicovka',
    nazev: 'Kam šla moje tisícovka',
    kratce: 'Tisícovka',
    popis: 'Rozpočet města přepočtený na jednoho člověka',
  },
  hospodareni: {
    klic: 'hospodareni',
    cesta: '/hospodareni',
    nazev: 'Hospodaření města',
    kratce: 'Hospodaření',
    popis: 'Rozpočet, plnění plánu, majetek a dluhy',
  },
  firmy: { klic: 'firmy', cesta: '/firmy', nazev: 'Firmy', popis: 'Kdo ve městě podniká' },
  propojeni: {
    klic: 'propojeni',
    cesta: '/propojeni',
    nazev: 'Kdo je v jakých firmách uvedený',
    kratce: 'Propojení',
    popis: 'Ve kterých firmách jsou uvedení zastupitelé',
  },
  zpravodaj: { klic: 'zpravodaj', cesta: '/zpravodaj', nazev: 'Zpravodaj', popis: 'Archiv čísel a článků' },
  temata: {
    klic: 'temata',
    cesta: '/#sledovana',
    nazev: 'Témata',
    popis: 'Vyberte si témata a sledujte, co v nich přibylo',
    jenOdkaz: true,
  },
  retez: {
    klic: 'retez',
    cesta: '/retez',
    nazev: 'Od usnesení ke smlouvě a k penězům',
    kratce: 'Od usnesení k penězům',
    popis: 'Co se schválilo, co se podepsalo, co se zaplatilo',
  },
  diagramy: { klic: 'diagramy', cesta: '/diagramy', nazev: 'Schémata', popis: 'Městské firmy a organizace ve schématech' },
  mapa: { klic: 'mapa', cesta: '/mapa', nazev: 'Mapa', popis: 'Památky, prameny a další vrstvy' },
  statistika: {
    klic: 'statistika',
    cesta: '/statistika',
    nazev: 'Čísla o městě',
    kratce: 'Čísla',
    popis: 'Obyvatelé, práce, cestovní ruch',
  },
  historie: { klic: 'historie', cesta: '/historie', nazev: 'Historie města', kratce: 'Historie', popis: 'Dějiny po obdobích' },
  volby: { klic: 'volby', cesta: '/volby', nazev: 'Volby', popis: 'Výsledky a účast po okrscích' },
  ucetObdobi: {
    klic: 'ucet-obdobi',
    cesta: '/ucet-obdobi',
    nazev: 'Účet volebního období',
    kratce: 'Účet období',
    popis: 'Jak zastupitelstvo hlasovalo od voleb 2022',
  },
  zdroje: {
    klic: 'zdroje',
    cesta: '/zdroje',
    nazev: 'Zdroje a poděkování',
    popis: 'Odkud data bereme a kdo je zveřejňuje',
    jenOdkaz: true,
  },
  oPrehledu: {
    klic: 'o-prehledu',
    cesta: '/o-prehledu',
    nazev: 'O přehledu',
    popis: 'Kdo za webem stojí, co přibylo a stav sběru dat',
    jenOdkaz: true,
  },
} satisfies Record<string, Sekce>;

/**
 * Hlavní nabídka: tři skupiny podle otázky, kterou si čtenář klade, a jedna
 * tlumená pro pokročilé. „Hledat“ stojí v hlavičce zvlášť (`SEKCE_HLEDAT`).
 *
 * Zprávy jsou tu vždycky; `Zaklad.astro` je z nabídky vyřadí, dokud žádná
 * nevyšla. Kdo seznam čte jinde, ať použije `nabidka({ sZpravami })`.
 */
export const NABIDKA: SkupinaSekci[] = [
  { nazev: 'Co se děje', sekce: [SEKCE_UVOD, SEKCE_ZPRAVY, S.zpravodaj, S.temata] },
  {
    nazev: 'Kdo rozhoduje',
    sekce: [S.usneseni, S.hlasovani, S.lide, S.komise, S.vysvedceni, S.slibnik, S.informace],
  },
  { nazev: 'Kam jdou peníze', sekce: [S.penize, S.tisicovka, S.hospodareni, S.firmy, S.propojeni] },
  {
    nazev: 'Pro pokročilé',
    vedlejsi: true,
    sekce: [S.retez, S.diagramy, S.mapa, S.statistika, S.historie, S.volby, S.ucetObdobi, S.zdroje, S.oPrehledu],
  },
];

/** Nabídka s Zprávami, nebo bez nich (když ještě žádná nevyšla). */
export function nabidka({ sZpravami }: { sZpravami: boolean }): SkupinaSekci[] {
  if (sZpravami) return NABIDKA;
  return NABIDKA.map((s) => ({ ...s, sekce: s.sekce.filter((o) => o.klic !== SEKCE_ZPRAVY.klic) }));
}

/**
 * Sekce s vlastními daty, seskupené jako v nabídce. Bez úvodu, zpráv
 * a hledání (ty mají vlastní řádek) a bez stránek `jenOdkaz`.
 *
 * Tohle čte tabulka stavu sběru (`stav_sekci.ts`) a rozcestník přes
 * `VSECHNY_SEKCE`. Dřív to byla zároveň nabídka; nabídka je teď `NABIDKA`.
 */
const MIMO_SKUPINY = new Set([SEKCE_UVOD.klic, SEKCE_ZPRAVY.klic, SEKCE_HLEDAT.klic]);
export const SKUPINY: SkupinaSekci[] = NABIDKA.map((s) => ({
  ...s,
  sekce: s.sekce.filter((o) => !o.jenOdkaz && !MIMO_SKUPINY.has(o.klic)),
})).filter((s) => s.sekce.length > 0);

/** Všechny sekce s daty v pořadí, ve kterém patří na rozcestník. */
export const VSECHNY_SEKCE: Sekce[] = [
  SEKCE_UVOD,
  SEKCE_ZPRAVY,
  ...SKUPINY.flatMap((s) => s.sekce),
  SEKCE_HLEDAT,
];

/** Ve které skupině nabídky leží otevřená stránka — ta se v nabídce označí. */
export function skupinaSekce(klic: string | undefined): string | undefined {
  if (!klic) return undefined;
  return NABIDKA.find((s) => s.sekce.some((o) => o.klic === klic))?.nazev;
}
