/* Jen pro build (čte data z disku) — nesmí se importovat z klientských skriptů. */
/**
 * Hlasovací historie jedné osoby ve zhuštěné podobě.
 *
 * Profil dlouho sloužícího zastupitele má přes deset tisíc hlasování. Do HTML
 * profilu jde jen výběr (nejnovější a ta, kde hlasoval proti nebo se zdržel),
 * všechno ostatní leží v `/lide/{id}.json` a načte se na kliknutí.
 */
import { jednou } from './cache';
import { nactiCiselnikTagu, nactiHlasovani } from './data';
import { datumKratke, nazevHlasu, nazevOrganu, nazevVysledku } from './format';
import { mapaTagu, zplostiHlasovani } from './prehledy';
import { nactiVazbyHlasovani } from './vazby';
import { esc, type RadekHistorie } from './historie_radek';

export interface HistorieOsoby {
  /** Všechna hlasování, od nejnovějšího (pořadí z dat). */
  vse: RadekHistorie[];
  /** Nejnovější hlasování. */
  posledni: RadekHistorie[];
  /** Nejnovější hlasování, kde hlasoval proti nebo se zdržel (bez těch z `posledni`). */
  protiNeboZdrzel: RadekHistorie[];
  /** Kolik hlasování celkem skončilo hlasem proti nebo zdržením. */
  protiNeboZdrzelCelkem: number;
  sVazbou: boolean;
}

/** Id tématu na název, pro tagy použité v daných řádcích. */
export function nazvyTemat(radky: RadekHistorie[]): Record<string, string> {
  const ciselnik = jednou('tagy-mapa', () => mapaTagu(jednou('tagy', nactiCiselnikTagu).data?.tagy ?? []));
  const ven: Record<string, string> = {};
  for (const r of radky) for (const t of r[5]) if (!(t in ven)) ven[t] = ciselnik.get(t)?.nazev ?? t;
  return ven;
}

export const POSLEDNICH = 30;
export const SPORNYCH = 30;

interface Zaznam {
  r: RadekHistorie;
  /** Hlasoval proti nebo se zdržel. */
  sporne: boolean;
}

function radky(): Map<string, Zaznam[]> {
  const soubory = jednou('hlasovani', nactiHlasovani);
  const vsechna = jednou('hlasovani-ploche', () => zplostiHlasovani(soubory.data ?? []));
  const vazby = jednou('vazby-hlasovani', nactiVazbyHlasovani).data.vazby;
  const sVazbou = new Set<string>();
  for (const v of vazby) if (v.osoba_id && v.hlasovani_id) sVazbou.add(`${v.osoba_id}|${v.hlasovani_id}`);

  const ven = new Map<string, Zaznam[]>();
  const odNejnovejsiho = [...vsechna].sort((a, b) => String(b.datum ?? '').localeCompare(String(a.datum ?? '')));
  for (const h of odNejnovejsiho) {
    const tagy = h.tagy;
    for (const j of h.jmenovite) {
      if (!j.osoba_id) continue;
      const hlas = typeof j.hlas === 'string' && j.hlas ? j.hlas : 'neuvedeno';
      const hlasText =
        esc(nazevHlasu(hlas)) +
        (j.omluven === true ? '<span class="stav-dat__zdroj"> (omluven)</span>' : '');
      const r: RadekHistorie = [
        datumKratke(h.datum),
        nazevOrganu(h.organ),
        h.nazev,
        hlasText,
        nazevVysledku(h.vysledek),
        tagy,
        sVazbou.has(`${j.osoba_id}|${h.id}`) ? 1 : 0,
      ];
      const z: Zaznam = { r, sporne: hlas === 'proti' || hlas === 'zdrzel' };
      const seznam = ven.get(j.osoba_id);
      if (seznam) seznam.push(z);
      else ven.set(j.osoba_id, [z]);
    }
  }
  return ven;
}

export function historieOsoby(osobaId: string): HistorieOsoby {
  const zaznamy = jednou('historie-osob', radky).get(osobaId) ?? [];
  const vse = zaznamy.map((z) => z.r);
  const posledni = vse.slice(0, POSLEDNICH);
  const sporne = zaznamy.filter((z) => z.sporne).map((z) => z.r);
  const mimoPosledni = sporne.filter((r) => !posledni.includes(r));
  return {
    vse,
    posledni,
    protiNeboZdrzel: mimoPosledni.slice(0, SPORNYCH),
    protiNeboZdrzelCelkem: sporne.length,
    sVazbou: vse.some((r) => r[6] === 1),
  };
}

