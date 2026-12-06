/**
 * Společné věci stránky `/retez` a jejích podstránek (`/retez/<druh>`).
 *
 * Úvodní stránka ukazuje jen nejvýznamnější položky, úplné tabulky jsou
 * na podstránkách po `RADKU` řádcích. Důvod je velikost: všech 2 564 spojení
 * v jednom HTML mělo přes megabajt a půl.
 */
import { jednou } from '../../lib/cache';
import { nactiJson } from '../../lib/data';
import {
  nactiNespojene,
  nactiRetezy,
  popisJistoty,
  type Jistota,
  type NespojeneUsneseni,
  type NespojenaSmlouva,
  type Retez,
} from '../../lib/vazby';

/** Řádků v tabulce na jedné podstránce. */
export const RADKU = 300;
/** Karet s celým řetězem u jedné jistoty na úvodní stránce. */
export const KARET = 10;
/** Řádků v ukázkové tabulce na úvodní stránce. */
export const UKAZKA = 15;

export type Druh =
  | 'vysoka'
  | 'stredni'
  | 'nizka'
  | 'bez-jistoty'
  | 'pred-usnesenim'
  | 'bez-usneseni'
  | 'bez-smlouvy';

export const DRUHY: Druh[] = [
  'vysoka',
  'stredni',
  'nizka',
  'bez-jistoty',
  'pred-usnesenim',
  'bez-usneseni',
  'bez-smlouvy',
];

/** Název stránky. Stejný je v nadpisu, v titulku i v drobečkové navigaci. */
export const NAZEV_STRANKY = 'Od usnesení ke smlouvě a k penězům';

/**
 * Texty ze zdroje psané pro programátora se čtenáři převádějí na běžnou češtinu.
 * Věty, které tu nejsou, zůstávají, jak je zdroj uvádí.
 */
export function lidskaVeta(t: string): string {
  return t
    .replace('Web to MUSÍ označit jako nepotvrzenou domněnku, ne jako zjištění.', 'Označujeme to jako nepotvrzenou domněnku, ne jako zjištění.')
    .replace(/jen v poli podpis_pred_usnesenim, není to shoda/g, 'smlouva je podepsaná před usnesením, takže to není shoda')
    .replace(/PŘED usnesením/g, 'před usnesením');
}

/** Texty se berou z `popisJistoty`, jen bez pomlčky uprostřed názvu a bez vývojářských vět. */
export function popisJistotyCisty(j: Jistota | 'varovani', zeZdroje: Record<string, string> = {}) {
  const p = popisJistoty(j as Jistota, zeZdroje);
  return { ...p, nazev: p.nazev.replace(/\s+[—–]\s+/g, ', '), vysvetleni: lidskaVeta(p.vysvetleni) };
}

/** Vysvětlení metody v řeči čtenáře. Klíč je pole ze zdroje, hodnota je nadpis a text. */
export const METODIKA_RETEZU: Record<string, [string, string]> = {
  co_to_je: [
    'Co spojení znamená',
    'Je to odhad vazby mezi bodem usnesení a smlouvou v registru smluv. Společný identifikátor neexistuje, spojení skládáme z nepřímých indicií. Není to úřední doklad, že smlouva vznikla z toho usnesení.',
  ],
  identita_povinna: [
    'Kdy spojení uložíme',
    'Spojení uložíme jen tehdy, když je v textu usnesení IČO nebo název protistrany. Samotná shoda částky a data je náhoda, ne důvod.',
  ],
  dph: [
    'DPH',
    'Usnesení běžně schvaluje cenu bez DPH, registr uvádí částku včetně. Zkoušíme sazby 21 %, 15 % a 12 % v obou směrech.',
  ],
  cas: [
    'Čas podpisu',
    'Hledáme podpis do 730 dní po usnesení. Podpis před usnesením není shoda. Takové případy vedeme zvlášť jako upozornění.',
  ],
  sklonovani: [
    'Skloňování názvů',
    'Názvy se v usneseních skloňují, a tak hledáme kmen slova. Shoda podle názvu je proto měkčí než shoda podle IČO.',
  ],
  vice_kandidatu: [
    'Víc možných usnesení',
    'U jedné smlouvy ukládáme až 3 body usnesení, když jsou stejně pravděpodobné. Rámcová smlouva a její dodatky se schvalují opakovaně a vybrat jeden bod by bylo hádání.',
  ],
  jednoznacnost: [
    'Jedinečnost dvojice',
    'Sledujeme, kolik bodů usnesení se uchází o tutéž smlouvu a kolik smluv téže firmy má stejný bod za svého nejlepšího kandidáta. Když je to v obou případech jedna, je dvojice v datech jediná svého druhu. Když je konkurentů víc než tři a nerozhoduje shoda částky ani číslo smlouvy, spojení vůbec neuložíme.',
  ],
  dodatky: [
    'Dodatky',
    'Dvojici s různým číslem dodatku zamítáme, protože jde o dvě různé listiny. Shodné číslo dodatku spojení výrazně posiluje.',
  ],
  castka_podezrela: [
    'Podezřelé částky',
    'U některých bodů usnesení je částka zjevně slepená s číslem rozpočtové položky. Takovou částku neopravujeme, jen ji označujeme.',
  ],
  mesto_neni_identita: [
    'Město se k poznání shody nepoužívá',
    'Název ani IČO města k poznání shody nepoužíváme, protože jsou v každém usnesení.',
  ],
  registr_od: [
    'Od kdy registr běží',
    'Registr smluv běží od 1. 7. 2016. Starší usnesení do seznamu schválených částek bez smlouvy nezařazujeme.',
  ],
  prah_velke: ['Co je velká částka', 'Za velkou považujeme částku od 1 000 000 Kč.'],
  nespojene: [
    'Chybějící usnesení nebo smlouva',
    'Chybějící usnesení u velké smlouvy může znamenat chybu našeho párování, ale i to, že se o smlouvě nehlasovalo. Uvádíme fakt, výklad necháváme na čtenáři.',
  ],
};

export function lidskaMetodikaRetezu(klic: string, text: string): { nadpis: string; text: string } {
  const zname = METODIKA_RETEZU[klic];
  if (zname) return { nadpis: zname[0], text: zname[1] };
  const n = klic.replace(/_/g, ' ');
  return { nadpis: n.charAt(0).toLocaleUpperCase('cs') + n.slice(1), text: lidskaVeta(text) };
}

export function nactiRetezAVse() {
  return jednou('retez-stranky', () => {
    const zRetezu = nactiRetezy();
    const zNespojenych = nactiNespojene();
    const generovano =
      nactiJson<{ generovano?: string }>('retez/retezy.json', {}).data?.generovano ?? null;
    const castka = (r: Retez) => r.smlouva?.castka_czk ?? 0;
    const poCastce = (a: Retez, b: Retez) => castka(b) - castka(a);
    const retezy = zRetezu.data.retezy;
    const podle = (j: Jistota) => retezy.filter((r) => r.jistota === j).sort(poCastce);
    const ceske = (a: number | null, b: number | null) => (b ?? -1) - (a ?? -1);
    return {
      zRetezu,
      zNespojenych,
      stavK: generovano,
      retezy,
      varovani: [...zRetezu.data.varovani].sort(poCastce),
      skupiny: {
        vysoka: podle('vysoka'),
        stredni: podle('stredni'),
        nizka: podle('nizka'),
        'bez-jistoty': podle(null),
      } as Record<'vysoka' | 'stredni' | 'nizka' | 'bez-jistoty', Retez[]>,
      nespojeneSmlouvy: [...zNespojenych.data.smlouvy].sort((a, b) =>
        ceske(a.castka_czk, b.castka_czk),
      ) as NespojenaSmlouva[],
      nespojenaUsneseni: [...zNespojenych.data.usneseni].sort((a, b) =>
        ceske(a.castka_czk, b.castka_czk),
      ) as NespojeneUsneseni[],
    };
  });
}

export function adresaDruhu(druh: Druh, strana = 1): string {
  return strana <= 1 ? `/retez/${druh}` : `/retez/${druh}/${strana}`;
}

export const NADPISY: Record<Druh, string> = {
  vysoka: 'Spojení s vysokou jistotou',
  stredni: 'Spojení se střední jistotou',
  nizka: 'Spojení s nízkou jistotou',
  'bez-jistoty': 'Spojení bez uvedené jistoty',
  'pred-usnesenim': 'Smlouva podepsaná před usnesením',
  'bez-usneseni': 'Velké smlouvy bez nalezeného usnesení',
  'bez-smlouvy': 'Schválené částky bez nalezené smlouvy',
};

/** Jedna věta k druhu seznamu. Čísla se doplňují z dat, nic se tu nepíše natvrdo. */
export const VYSVETLENI: Record<'vysoka' | 'stredni' | 'nizka' | 'bez-jistoty' | 'pred-usnesenim', string> = {
  vysoka: 'Spojení stojí na shodě identifikátorů usnesení a smlouvy.',
  stredni: 'Firma a čas sedí, jedna z pevných indicií chybí.',
  nizka: 'Sedí jen firma. Že smlouva vznikla z tohoto usnesení, nemáme doložené.',
  'bez-jistoty': 'U těchto spojení zdroj jistotu neuvádí.',
  'pred-usnesenim':
    'Údaje si odpovídají, ale smlouva je podepsaná dřív než usnesení. Zdroj ji proto vede jako upozornění, ne jako spojení. Příčin může být víc: chyba v datech, dodatek ke starší smlouvě nebo dodatečné schválení. Která platí, nevíme.',
};

/** Řádky jednoho druhu seznamu, seřazené podle částky. */
export function radkyDruhu(druh: Druh) {
  const v = nactiRetezAVse();
  switch (druh) {
    case 'vysoka':
    case 'stredni':
    case 'nizka':
    case 'bez-jistoty':
      return v.skupiny[druh];
    case 'pred-usnesenim':
      return v.varovani;
    case 'bez-usneseni':
      return v.nespojeneSmlouvy;
    case 'bez-smlouvy':
      return v.nespojenaUsneseni;
  }
}

