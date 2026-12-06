/**
 * Souhrn týdenního vydání: nadpis, tři věty „co je důležité“ a popis pro
 * vyhledávače. Všechno se skládá z dat vydání, žádné číslo není natvrdo.
 *
 * Pravidla pro věty:
 *   - názvy se necitují useknuté; když je název moc dlouhý, věta se řekne
 *     bez něj,
 *   - věta nezačíná počtem,
 *   - dokumenty jiných úřadů z úřední desky (kraj, svazek obcí) se jako to
 *     důležité z radnice nevydávají,
 *   - u smlouvy se rozlišuje objednatel (organizace města) a dodavatel; když
 *     je v registru jako protistrana uvedená sama organizace města, dodavatel
 *     se nejmenuje.
 *
 * Formát vydání se čte tolerantně: když sekce nebo pole chybí, příslušná
 * věta se prostě nevytvoří.
 */
import type { SekceVydani, Vydani } from './data';
import { bezDiakritiky, cislo, datum, kc, nazevVysledku, obdobiText, sklonuj } from './format';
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
  return typeof h === 'string' && h.trim() ? h.replace(/\s+/g, ' ').trim() : null;
}

function cis(o: Obj, k: string): number | null {
  const h = o[k];
  return typeof h === 'number' && Number.isFinite(h) ? h : null;
}

const NBSP = ' ';
const MESICE = 'ledna|února|března|dubna|května|června|července|srpna|září|října|listopadu|prosince';

/**
 * Nezlomitelné mezery tam, kde by zalomený řádek roztrhl jeden údaj:
 * „693 000 | Kč“, „596 tis. | Kč“, „3. 2. | 2027“, „29. | listopadu“,
 * „GmbH & | Co. KG“, „č. p. | 315“.
 */
export function pevneMezery(s: string): string {
  return s
    .replace(/(\d) (?=(Kč|tis\.|mil\.|mld\.|%))/g, `$1${NBSP}`)
    .replace(/(tis\.|mil\.|mld\.) (?=Kč)/g, `$1${NBSP}`)
    .replace(/(\d{1,2}\.) (?=\d)/g, `$1${NBSP}`)
    .replace(new RegExp(`(\\d{1,2}\\.) (?=(${MESICE}))`, 'g'), `$1${NBSP}`)
    .replace(new RegExp(`(${MESICE}) (?=\\d{4})`, 'g'), `$1${NBSP}`)
    .replace(/ & /g, `${NBSP}& `)
    .replace(/\bCo\. (?=KG)/g, `Co.${NBSP}`)
    .replace(/(?<=^|[\s(])(č\.|p\.|čp\.|s\.|r\.) (?=[\dpro])/g, `$1${NBSP}`);
}

/** Název smí do věty jen celý. Delší vrací null a věta se řekne bez něj. */
export function celyNazev(text: string | null | undefined, max: number): string | null {
  if (!text) return null;
  /* Tečka na konci se umaže, ledaže končí zkratkou („Goethovo nám.“). */
  let t = bezVerzalek(text.replace(/\s+/g, ' ').trim());
  if (/\.$/.test(t) && !/(^|\s)\S{1,4}\.$/.test(t)) t = t.replace(/\.+$/, '');
  return t && t.length <= max ? t : null;
}

/** „Oprava výměníku“ → „oprava výměníku“; zkratky a vlastní jména („ZUŠ“, „Habrda“) nechá být. */
function malym(t: string): string {
  const velke = (c: string | undefined) => Boolean(c) && c !== c!.toLowerCase();
  const druheSlovo = t.split(/\s+/)[1];
  if (!velke(t[0]) || velke(t[1]) || velke(druheSlovo?.[0])) return t;
  return t[0].toLowerCase() + t.slice(1);
}

/** Firma z registru bývá „SPRÁVA MĚSTSKÝCH SPORTOVIŠŤ příspěvková organizace“: verzálky se opraví jen na začátku. */
function firmaBezVerzalek(nazev: string): string {
  const slova = nazev.trim().split(/\s+/);
  let n = 0;
  while (n < slova.length && slova[n].length > 1 && slova[n] === slova[n].toUpperCase() && /[A-ZÁ-Ž]/.test(slova[n])) n++;
  if (n < 2 || n === slova.length) return bezVerzalek(nazev);
  return `${bezVerzalek(slova.slice(0, n).join(' '))} ${slova.slice(n).join(' ')}`;
}

const klicFirmy = (s: string) =>
  bezDiakritiky(s)
    .toLowerCase()
    .replace(/,?\s*(prispevkova organizace|p\.\s*o\.|s\.\s*r\.\s*o\.|a\.\s*s\.)\s*$/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * Protistrana je v registru totožná s organizací města, která smlouvu
 * zveřejnila (chyba ve zdroji). Pak nevíme, kdo je dodavatel.
 */
export function protistranaJeSama(subjekt: string | null, protistrana: string | null): boolean {
  if (!subjekt || !protistrana) return false;
  const a = klicFirmy(subjekt);
  const b = klicFirmy(protistrana);
  return Boolean(a && b) && (a === b || a.startsWith(b) || b.startsWith(a));
}

/** Dokument jiného úřadu na městské desce: kraj, svazek obcí, jiná obec. */
export function ciziUrad(o: Obj): boolean {
  const n = `${txt(o, 'nazev') ?? ''} ${txt(o, 'kategorie') ?? ''}`;
  return /\bkraj(e|i|em)?\b|krajsk|\bDSO\b|svazek obcí|salony evropy/i.test(n);
}

const sekceId = (v: Vydani, id: string) => (v.sekce ?? []).find((s) => s.id === id);

export interface SouhrnVydani {
  /** Období vydání slovy („22. až 29. listopadu 2026“) nebo null. */
  obdobi: string | null;
  /** Nejdůležitější věc týdne jednou frází, nebo null. */
  hlavni: string | null;
  /** Nadpis H1: období a to hlavní. */
  nadpis: string;
  /** Až tři věty „co je důležité“. */
  vety: string[];
  /** Popis pro vyhledávače, do 155 znaků, jen celé věty. */
  popis: string;
  /** Okamžik vydání pro JSON-LD (ISO). */
  vydano: string | null;
}

export function souhrnVydani(v: Vydani): SouhrnVydani {
  const obdobi = obdobiText(v.obdobi_od ?? null, v.obdobi_do ?? null) ?? v.obdobi ?? null;

  /* ── Usnesení rady a zastupitelstva ── */
  const usneseni = polozky(sekceId(v, 'z-radnice'));
  let vetaUsneseni: string | null = null;
  let hlavniUsneseni: string | null = null;
  if (usneseni.length > 0) {
    const vyznamna = usneseni.find((p) => p.vyznamne === true && celyNazev(txt(p, 'nazev'), 110));
    const nejvyssi = [...usneseni]
      .filter((p) => cis(p, 'castka_czk') !== null && celyNazev(txt(p, 'nazev'), 110))
      .sort((a, b) => (cis(b, 'castka_czk') ?? 0) - (cis(a, 'castka_czk') ?? 0))[0];
    const vybrane = vyznamna ?? nejvyssi ?? null;
    const nazev = vybrane ? celyNazev(txt(vybrane, 'nazev'), 110) : null;
    const pocet = `${cislo(usneseni.length)} ${sklonuj(usneseni.length, 'usnesení', 'usnesení', 'usnesení')}`;
    if (vybrane && nazev) {
      const vysledek = txt(vybrane, 'vysledek');
      const stav = vysledek ? nazevVysledku(vysledek).toLowerCase() : null;
      vetaUsneseni =
        `Z radnice je ${vyznamna ? 'nejdůležitější' : 'finančně největší'} bod „${nazev}“` +
        `${stav ? ` (${stav})` : ''}. Celkem za týden přibylo ${pocet}.`;
      hlavniUsneseni = vyznamna ? `radnice projednala bod „${nazev}“` : null;
    } else {
      vetaUsneseni = `Rada a zastupitelstvo za týden přijaly ${pocet}.`;
    }
  }

  /* ── Největší nová smlouva ── */
  const smlouvy = polozky(sekceId(v, 'penize'));
  const sCastkou = smlouvy.filter((p) => cis(p, 'castka_czk') !== null);
  const nejvetsi = [...sCastkou].sort((a, b) => (cis(b, 'castka_czk') ?? 0) - (cis(a, 'castka_czk') ?? 0))[0];
  let vetaSmlouva: string | null = null;
  let hlavniSmlouva: string | null = null;
  if (nejvetsi) {
    const castka = kc(cis(nejvetsi, 'castka_czk'));
    const predmet = celyNazev(txt(nejvetsi, 'predmet'), 110);
    const subjekt = txt(nejvetsi, 'subjekt');
    const firma = txt(nejvetsi, 'protistrana');
    /* Kdo komu dodává, z registru spolehlivě nevyčteme (nájem, dotace,
       dodatek). Věta proto říká jen, kdo je na straně města a kdo na druhé. */
    const druha = firma && !protistranaJeSama(subjekt, firma) ? firmaBezVerzalek(firma).replace(/\.$/, '') : null;
    const casti = [`Největší nová smlouva v registru má hodnotu ${castka}.`];
    if (predmet) casti.push(`Jmenuje se „${predmet}“.`);
    const strana = subjekt
      ? /^město\s/i.test(subjekt)
        ? 'Uzavírá ji přímo město'
        : `Za město ji uzavírá ${firmaBezVerzalek(subjekt)}`
      : null;
    if (strana) casti.push(`${strana}${druha ? `, druhou stranou je ${druha}` : ''}.`);
    else if (druha) casti.push(`Druhou stranou je ${druha}.`);
    vetaSmlouva = casti.join(' ');
    const predmetDoNadpisu = celyNazev(txt(nejvetsi, 'predmet'), 90);
    if (predmetDoNadpisu && !/\s[-–]\s|\sx\s/.test(predmetDoNadpisu)) {
      hlavniSmlouva = `${malym(predmetDoNadpisu)} za ${castka}`;
    }
  }

  /* ── Nejbližší jednání města: pozvánka nebo program zasedání na úřední desce ── */
  const deska = polozky(sekceId(v, 'uredni-deska'));
  const pozvanka = deska.find((p) => {
    const n = txt(p, 'nazev') ?? '';
    return /(pozvánka|program)/i.test(n) && /(zasedání|jednání)/i.test(n) && !ciziUrad(p);
  });
  let vetaJednani: string | null = null;
  let hlavniJednani: string | null = null;
  if (pozvanka) {
    const n = txt(pozvanka, 'nazev')!;
    const m = /(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})/.exec(n);
    const kdy = m ? datum(`${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`) : null;
    const cely = celyNazev(n, 110);
    vetaJednani = cely
      ? `Na úřední desce visí „${cely}“${kdy ? `, jednání je ${kdy}` : ''}.`
      : `Na úřední desce visí pozvánka na zasedání${kdy ? `, jednání je ${kdy}` : ''}.`;
    const kratky = celyNazev(n, 90);
    if (kratky) hlavniJednani = malym(kratky);
  }

  /* ── Náhradní věty, když předchozí chybí ── */
  const media = polozky(sekceId(v, 'media'));
  const clanek = media.find((p) => txt(p, 'titulek'));
  let vetaMedia: string | null = null;
  if (clanek) {
    const titulek = celyNazev(txt(clanek, 'titulek'), 120);
    const zdroj = txt(clanek, 'zdroj');
    vetaMedia = titulek
      ? `O městě vyšel článek „${titulek}“${zdroj ? ` (${zdroj})` : ''}.`
      : zdroj
        ? `O městě vyšel článek v médiu ${zdroj}.`
        : null;
  }

  const zpravodaj = polozky(sekceId(v, 'zpravodaj'))[0];
  const clanku = zpravodaj ? cis(zpravodaj, 'clanku') : null;
  const vetaZpravodaj =
    zpravodaj && txt(zpravodaj, 'nazev')
      ? `Vyšel ${bezVerzalek(txt(zpravodaj, 'nazev'))}${
          clanku !== null ? `, má ${cislo(clanku)} ${sklonuj(clanku, 'článek', 'články', 'článků')}` : ''
        }.`
      : null;

  const akce = polozky(sekceId(v, 'akce'));
  const vetaAkce =
    akce.length > 0
      ? `Kalendář akcí ve městě má na tenhle týden ${cislo(akce.length)} ${sklonuj(akce.length, 'akci', 'akce', 'akcí')}.`
      : null;

  const vety = [vetaUsneseni, vetaSmlouva, vetaJednani, vetaMedia, vetaZpravodaj, vetaAkce]
    .filter((x): x is string => Boolean(x))
    .slice(0, 3)
    .map((x) => pevneMezery(x.replace(/\.\.$/, '.')));

  /* ── To hlavní do nadpisu: věc, ne počet ── */
  let hlavni: string | null = hlavniUsneseni ?? hlavniJednani ?? hlavniSmlouva;
  if (!hlavni && nejvetsi) hlavni = `největší nová smlouva města má hodnotu ${kc(cis(nejvetsi, 'castka_czk'))}`;
  if (!hlavni && smlouvy.length > 0) hlavni = 'nové smlouvy města';
  if (!hlavni && usneseni.length > 0) hlavni = 'co schválila radnice';
  if (!hlavni && clanek && celyNazev(txt(clanek, 'titulek'), 90)) hlavni = `„${celyNazev(txt(clanek, 'titulek'), 90)}“`;

  const nadpis = pevneMezery(
    obdobi ? (hlavni ? `${obdobi}: ${hlavni}` : `Přehled za ${obdobi}`) : (v.nazev ?? `Vydání ${v.id}`),
  );

  const zaklad = obdobi ? `Co radnice a město Mariánské Lázně zveřejnily v týdnu ${obdobi}.` : '';
  const popis = popisZDat([zaklad, ...vety].filter(Boolean).join(' '));

  return { obdobi, hlavni, nadpis, vety, popis, vydano: v.datum ?? null };
}
