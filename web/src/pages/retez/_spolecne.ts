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

/** Texty se berou z `popisJistoty`, jen bez pomlčky uprostřed názvu. */
export function popisJistotyCisty(j: Jistota | 'varovani', zeZdroje: Record<string, string> = {}) {
  const p = popisJistoty(j as Jistota, zeZdroje);
  return { ...p, nazev: p.nazev.replace(/\s+[—–]\s+/g, ', ') };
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

