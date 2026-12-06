/**
 * Záznamy k tématům (usnesení, hlasování, články zpravodaje).
 *
 * Stránka tématu dřív vypisovala všechny záznamy najednou a u „Dopravy“
 * měla přes 1,6 MB. Teď má každé téma stránku s 5 nejnovějšími záznamy,
 * časovou osou a odkazy na stránky po ročnících (`/temata/{téma}/{rok}`).
 * Záznamy se skládají jednou za build a sdílí je obě stránky.
 */
import { jednou } from './cache';
import { nactiCiselnikTagu, nactiClanky, nactiHlasovani, nactiUsneseni, type Tag } from './data';
import { zplostiHlasovani, zplostiUsneseni } from './prehledy';
import { esc } from './polozka_hlasovani';
import { bezVerzalek } from './text';
import { datumKratke, kc, nazevOrganu, nazevVysledku, orez } from './format';

export interface Udalost {
  datum: string;
  druh: 'usneseni' | 'hlasovani' | 'clanek';
  nadpis: string;
  popis: string | null;
  meta: string;
  odkaz: string | null;
}

export const NAZVY_DRUHU: Record<Udalost['druh'], string> = {
  usneseni: 'Usnesení',
  hlasovani: 'Hlasování',
  clanek: 'Zpravodaj',
};

export interface DataTemat {
  tagy: Tag[];
  udalosti: Map<string, Udalost[]>;
}

/** Všechna témata a jejich záznamy, nejnovější první. Počítá se jednou za build. */
export function nactiDataTemat(): DataTemat {
  return jednou('temata:udalosti', () => {
    const { data: ciselnik } = nactiCiselnikTagu();
    const tagy = ciselnik?.tagy ?? [];
    const { data: usneseniSoubory } = nactiUsneseni();
    const { data: hlasovaniSoubory } = nactiHlasovani();
    const { data: clanky } = nactiClanky();

    const udalosti = new Map<string, Udalost[]>(tagy.map((t) => [t.id, []]));
    const pridej = (tag: string, u: Udalost) => udalosti.get(tag)?.push(u);

    for (const u of zplostiUsneseni(usneseniSoubory ?? [])) {
      const zaznam: Udalost = {
        datum: u.datum,
        druh: 'usneseni',
        nadpis: bezVerzalek(u.nazev),
        popis: u.text ? orez(u.text, 180) : null,
        meta: `${nazevOrganu(u.organ)} · bod ${u.cislo}${typeof u.castka_czk === 'number' ? ` · ${kc(u.castka_czk)}` : ''}`,
        odkaz: u.url ?? null,
      };
      for (const t of u.tagy ?? []) pridej(t, zaznam);
    }

    for (const h of zplostiHlasovani(hlasovaniSoubory ?? [])) {
      const zaznam: Udalost = {
        datum: h.datum,
        druh: 'hlasovani',
        nadpis: bezVerzalek(h.nazev),
        popis: `${nazevVysledku(h.vysledek)}: pro ${h.pro}, proti ${h.proti}, zdrželo se ${h.zdrzel}`,
        meta: `${nazevOrganu(h.organ)} · bod ${h.bod}`,
        odkaz: null,
      };
      for (const t of h.tagy) pridej(t, { ...zaznam, odkaz: `/hlasovani/tag/${t}` });
    }

    for (const c of clanky ?? []) {
      const m = /^(\d{4})-(\d{2})/.exec(c.cislo ?? '');
      const zaznam: Udalost = {
        datum: m ? `${m[1]}-${m[2]}-01` : '',
        druh: 'clanek',
        nadpis: c.nadpis,
        popis: c.perex ? orez(c.perex, 180) : null,
        meta: `Zpravodaj ${m ? `${Number(m[2])}/${m[1]}` : c.cislo}${c.strana ? `, strana ${c.strana}` : ''}`,
        odkaz: `/zpravodaj/${c.cislo}`,
      };
      for (const t of c.tagy ?? []) pridej(t, zaznam);
    }

    for (const seznam of udalosti.values()) seznam.sort((a, b) => b.datum.localeCompare(a.datum));
    return { tagy, udalosti };
  });
}

/** Roky, ve kterých téma něco má, od nejnovějšího, s počtem záznamů. */
export function rokyTematu(udalosti: Udalost[]): { rok: string; pocet: number }[] {
  const m = new Map<string, number>();
  for (const u of udalosti) {
    const rok = u.datum.slice(0, 4);
    if (/^\d{4}$/.test(rok)) m.set(rok, (m.get(rok) ?? 0) + 1);
  }
  return [...m.entries()].map(([rok, pocet]) => ({ rok, pocet })).sort((a, b) => b.rok.localeCompare(a.rok));
}

/** Jeden záznam jako HTML. Cizí text jde přes `esc()`. */
export function polozkaHtml(u: Udalost): string {
  const nadpis = u.odkaz
    ? `<a href="${esc(u.odkaz)}"${u.odkaz.startsWith('http') ? ' rel="noreferrer noopener"' : ''}>${esc(u.nadpis)}</a>`
    : esc(u.nadpis);
  const popis = u.popis ? `<p>${esc(u.popis)}</p>` : '';
  return (
    `<li class="polozka"><div class="polozka__hlava">` +
    `<span>${esc(NAZVY_DRUHU[u.druh])}</span>` +
    `<span>${esc(datumKratke(u.datum))}</span>` +
    `<span>${esc(u.meta)}</span></div>` +
    `<h3 class="polozka__nazev">${nadpis}</h3>${popis}</li>`
  );
}

/** Věta o jednom záznamu pro blok „Teď aktuální“. */
export function vetaZaznamu(u: Udalost): string {
  const kdy = u.druh === 'clanek' ? u.meta : `${datumKratke(u.datum)}, ${u.meta}`;
  return `${kdy}: ${u.nadpis}`;
}
