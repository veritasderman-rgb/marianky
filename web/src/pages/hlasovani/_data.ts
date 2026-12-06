/**
 * Společné podklady stránek hlasování a datových souborů pod /hlasovani/data.
 *
 * Soubor začíná podtržítkem, takže z něj Astro nedělá stránku. Načtení se
 * drží v paměti po dobu buildu: stránek hlasování je přes čtyřicet a každá
 * by jinak četla a skládala všech dvanáct tisíc hlasování znovu.
 */
import { nactiCiselnikTagu, nactiHlasovani, nactiProtistrany } from '../../lib/data';
import { mapaTagu, seradRoky, zplostiHlasovani, type PolozkaHlasovani } from '../../lib/prehledy';
import { nactiVazbyHlasovani, vazbyPodleHlasovani } from '../../lib/vazby';
import { jeSporne, zaznamZPolozky, type TabulkaLidi, type ZaznamHlasovani } from '../../lib/polozka_hlasovani';

function sestav() {
  const zHlasovani = nactiHlasovani();
  const zTagu = nactiCiselnikTagu();
  const zVazeb = nactiVazbyHlasovani();
  const vazby = vazbyPodleHlasovani(zVazeb.data.vazby);
  const zname = new Set((nactiProtistrany().data.protistrany ?? []).map((p) => p.klic));
  const polozky = zplostiHlasovani(zHlasovani.data ?? []);
  const sporna = polozky.filter(jeSporne);
  const ciselnik = mapaTagu(zTagu.data?.tagy ?? []);
  const nazvyTagu: Record<string, string> = {};
  for (const [klic, tag] of ciselnik) nazvyTagu[klic] = tag.nazev;
  const roky = seradRoky(polozky);
  /* „Stav k“ = den posledního jednání v datech. Polozky jsou seřazené od nejnovějšího. */
  const stavK = polozky.find((p) => p.datum)?.datum ?? null;
  return { zHlasovani, zTagu, zVazeb, vazby, zname, polozky, sporna, ciselnik, nazvyTagu, roky, stavK };
}

let ulozene: ReturnType<typeof sestav> | null = null;

export function podkladyHlasovani() {
  ulozene ??= sestav();
  return ulozene;
}

/** Obsah datového souboru pro načítání na kliknutí. */
export interface SouborHlasovani {
  /** Názvy témat podle klíče. */
  tn: Record<string, string>;
  /** Tabulka lidí k rozpisům. */
  l: TabulkaLidi;
  z: ZaznamHlasovani[];
}

export function souborHlasovani(polozky: PolozkaHlasovani[]): SouborHlasovani {
  const { vazby, zname, nazvyTagu } = podkladyHlasovani();
  const poradi = new Map<string, number>();
  const l: TabulkaLidi = [];
  const index = (id: string, jmeno: string, strana: string | null) => {
    let i = poradi.get(id);
    if (i === undefined) {
      i = l.length;
      poradi.set(id, i);
      l.push([id, jmeno, strana]);
    }
    return i;
  };
  const z = polozky.map((h) => {
    const zaznam = zaznamZPolozky(h, vazby.get(h.id) ?? [], zname);
    if (h.jmenovite.length) {
      const j: number[][] = [[], [], [], []];
      for (const v of h.jmenovite) {
        const i = index(v.osoba_id, v.jmeno, v.strana ?? null);
        j[v.hlas === 'pro' ? 0 : v.hlas === 'proti' ? 1 : v.hlas === 'zdrzel' ? 2 : 3].push(i);
      }
      zaznam.j = j;
    }
    return zaznam;
  });
  return { tn: nazvyTagu, l, z };
}

/** Kam se pro data sahá. Šablona `{rok}` se v prohlížeči nahradí rokem. */
export const ZDROJ_SPORNA = '/hlasovani/data/sporna.json';
export const ZDROJ_ROK = '/hlasovani/data/{rok}.json';
