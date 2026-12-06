/**
 * Souhrn týdenního vydání: nadpis, tři věty „co je důležité“ a popis pro
 * vyhledávače. Všechno se skládá z dat vydání, žádné číslo není natvrdo.
 *
 * Formát vydání se čte tolerantně: když sekce nebo pole chybí, příslušná
 * věta se prostě nevytvoří.
 */
import type { SekceVydani, Vydani } from './data';
import { cislo, datum, kc, nazevVysledku, obdobiText, sklonuj, kcZkraceno } from './format';
import { popisZDat } from './seo';
import { bezVerzalek } from './text';

type Obj = Record<string, unknown>;

function polozky(s: SekceVydani | undefined): Obj[] {
  return (Array.isArray(s?.polozky) ? s!.polozky : []).filter(
    (p): p is Obj => Boolean(p) && typeof p === 'object' && !Array.isArray(p),
  );
}

function txt(o: Obj, k: string): string | null {
  const h = o[k];
  return typeof h === 'string' && h.trim() ? h.trim() : null;
}

function cis(o: Obj, k: string): number | null {
  const h = o[k];
  return typeof h === 'number' && Number.isFinite(h) ? h : null;
}

/** Zkrátí text na celé slovo; konec doplní „…“. */
function zkrat(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const rez = t.slice(0, max);
  const mezera = rez.lastIndexOf(' ');
  return `${(mezera > max * 0.6 ? rez.slice(0, mezera) : rez).replace(/[\s,;:.–-]+$/, '')}…`;
}

/** Firma z registru bývá „SPRÁVA MĚSTSKÝCH SPORTOVIŠŤ příspěvková organizace“: verzálky se opraví jen na začátku. */
function firmaBezVerzalek(nazev: string): string {
  const slova = nazev.trim().split(/\s+/);
  let n = 0;
  while (n < slova.length && slova[n].length > 1 && slova[n] === slova[n].toUpperCase() && /[A-ZÁ-Ž]/.test(slova[n])) n++;
  if (n < 2 || n === slova.length) return bezVerzalek(nazev);
  return `${bezVerzalek(slova.slice(0, n).join(' '))} ${slova.slice(n).join(' ')}`;
}

const sekceId = (v: Vydani, id: string) => (v.sekce ?? []).find((s) => s.id === id);

export interface SouhrnVydani {
  /** Období vydání slovy („22. až 29. listopadu 2026“) nebo null. */
  obdobi: string | null;
  /** Hlavní údaj týdne („8 nových smluv za 1,5 mil. Kč“) nebo null. */
  hlavni: string | null;
  /** Nadpis H1: období a to hlavní. */
  nadpis: string;
  /** Až tři věty „co je důležité“. */
  vety: string[];
  /** Popis pro vyhledávače, 120 až 155 znaků, když data stačí. */
  popis: string;
  /** Okamžik vydání pro JSON-LD (ISO). */
  vydano: string | null;
}

export function souhrnVydani(v: Vydani): SouhrnVydani {
  const obdobi = obdobiText(v.obdobi_od ?? null, v.obdobi_do ?? null) ?? v.obdobi ?? null;

  /* ── Usnesení rady a zastupitelstva ── */
  const usneseni = polozky(sekceId(v, 'z-radnice'));
  let vetaUsneseni: string | null = null;
  if (usneseni.length > 0) {
    const vyznamna = usneseni.find((p) => p.vyznamne === true);
    const nejvyssi = [...usneseni]
      .filter((p) => cis(p, 'castka_czk') !== null)
      .sort((a, b) => (cis(b, 'castka_czk') ?? 0) - (cis(a, 'castka_czk') ?? 0))[0];
    const vybrane = vyznamna ?? nejvyssi ?? usneseni[0];
    const nazev = txt(vybrane, 'nazev');
    if (nazev) {
      const castka = cis(vybrane, 'castka_czk');
      const vysledek = txt(vybrane, 'vysledek');
      const detail = [vysledek ? nazevVysledku(vysledek).toLowerCase() : null, castka !== null ? kc(castka) : null]
        .filter(Boolean)
        .join(', ');
      const zaklad = vyznamna ? 'nejdůležitější je' : nejvyssi ? 'nejvyšší částka je u bodu' : 'první je';
      vetaUsneseni =
        `Z radnice máme ${cislo(usneseni.length)} ${sklonuj(usneseni.length, 'usnesení', 'usnesení', 'usnesení')}, ` +
        `${zaklad} „${zkrat(bezVerzalek(nazev), 120)}“${detail ? ` (${detail})` : ''}.`;
    }
  }

  /* ── Největší nová smlouva ── */
  const smlouvy = polozky(sekceId(v, 'penize'));
  const sCastkou = smlouvy.filter((p) => cis(p, 'castka_czk') !== null);
  const nejvetsi = [...sCastkou].sort((a, b) => (cis(b, 'castka_czk') ?? 0) - (cis(a, 'castka_czk') ?? 0))[0];
  let vetaSmlouva: string | null = null;
  if (nejvetsi) {
    const predmet = txt(nejvetsi, 'predmet');
    const firma = txt(nejvetsi, 'protistrana');
    const dne = txt(nejvetsi, 'datum');
    const dodavatel = firma ? `, dodavatelem je ${firmaBezVerzalek(firma)}` : '';
    const co = predmet ? `: ${zkrat(predmet, 110)}` : '';
    const kdy = dne ? ` (${datum(dne)})` : '';
    vetaSmlouva = `Největší nová smlouva v registru je na ${kc(cis(nejvetsi, 'castka_czk'))}${dodavatel}${co}${kdy}.`
      .replace(/…\.$/, '…')
      .replace(/\.\)\.$/, '.)');
  }

  /* ── Nejbližší jednání: pozvánka nebo program zasedání na úřední desce ── */
  const deska = polozky(sekceId(v, 'uredni-deska'));
  const pozvanka = deska.find((p) => {
    const n = txt(p, 'nazev') ?? '';
    return /(pozvánka|program)/i.test(n) && /(zasedání|jednání)/i.test(n);
  });
  let vetaJednani: string | null = null;
  if (pozvanka) {
    const n = txt(pozvanka, 'nazev')!;
    const m = /(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})/.exec(n);
    const kdy = m ? datum(`${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`) : null;
    vetaJednani = `Na úřední desce je dokument „${zkrat(n, 110)}“${kdy ? `, jednání je ${kdy}` : ''}.`;
  }

  /* ── Náhradní věty, když předchozí chybí ── */
  const media = polozky(sekceId(v, 'media'));
  const clanek = media.find((p) => txt(p, 'titulek'));
  const vetaMedia = clanek
    ? `Média psala o městě: „${zkrat(txt(clanek, 'titulek')!, 110)}“${txt(clanek, 'zdroj') ? ` (${txt(clanek, 'zdroj')})` : ''}.`
    : null;

  const zpravodaj = polozky(sekceId(v, 'zpravodaj'))[0];
  const vetaZpravodaj =
    zpravodaj && txt(zpravodaj, 'nazev')
      ? `Vyšel ${bezVerzalek(txt(zpravodaj, 'nazev'))}${
          cis(zpravodaj, 'clanku') !== null ? `, má ${cislo(cis(zpravodaj, 'clanku'))} ${sklonuj(cis(zpravodaj, 'clanku')!, 'článek', 'články', 'článků')}` : ''
        }.`
      : null;

  const akce = polozky(sekceId(v, 'akce'));
  const vetaAkce =
    akce.length > 0
      ? `Ve městě je na tenhle týden ${cislo(akce.length)} ${sklonuj(akce.length, 'akce', 'akce', 'akcí')} (kino, koncerty, přednášky).`
      : null;

  const vety = [vetaUsneseni, vetaSmlouva, vetaJednani, vetaMedia, vetaZpravodaj, vetaAkce]
    .filter((x): x is string => Boolean(x))
    .slice(0, 3);

  /* ── Hlavní údaj do nadpisu ── */
  const casti: string[] = [];
  if (usneseni.length > 0) {
    casti.push(`${cislo(usneseni.length)} ${sklonuj(usneseni.length, 'usnesení', 'usnesení', 'usnesení')} z radnice`);
  }
  if (smlouvy.length > 0) {
    const objem = sCastkou.reduce((s, p) => s + (cis(p, 'castka_czk') ?? 0), 0);
    casti.push(
      `${cislo(smlouvy.length)} ${sklonuj(smlouvy.length, 'nová smlouva', 'nové smlouvy', 'nových smluv')}` +
        (sCastkou.length === smlouvy.length && objem > 0 ? ` za ${kcZkraceno(objem, true)}` : ''),
    );
  }
  if (casti.length === 0) {
    const prvni = (v.sekce ?? []).find((s) => polozky(s).length > 0);
    if (prvni) casti.push(`${cislo(polozky(prvni).length)} ${prvni.nadpis.toLowerCase()}`);
  }
  const hlavni = casti.length > 0 ? casti.join(' a ') : null;

  const nadpis = obdobi
    ? hlavni
      ? `${obdobi}: ${hlavni}`
      : `Přehled za ${obdobi}`
    : (v.nazev ?? `Vydání ${v.id}`);

  const zaklad = obdobi ? `Týdenní přehled za ${obdobi}${hlavni ? `: ${hlavni}` : ''}.` : '';
  const popis = popisZDat([zaklad, ...vety].filter(Boolean).join(' '));

  return { obdobi, hlavni, nadpis, vety, popis, vydano: v.datum ?? null };
}
