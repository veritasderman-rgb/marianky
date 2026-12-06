/**
 * Příprava podkladů pro dashboard peněz.
 *
 * Vše se počítá při buildu z `data/penize/agregace/protistrany.json`.
 * Počty smluv za jednotlivé roky v agregaci nejsou — dopočítávají se
 * z `data/penize/smlouvy/*.json`, pokud existují. Když ne, do UI se napíše
 * „v datech není". Nic se nedohaduje.
 */
import {
  klicProtistrany as klicZ,
  nactiProtistrany,
  nactiSmlouvy,
  type AgregaceProtistran,
  type Nacteno,
  type Protistrana,
  type Smlouva,
  type SmlouvySubjektu,
} from './data';
import { souvisleRoky, type RadekHeatmapy, type SerieSkladana } from './grafy';
import { sestavRegistr, type RegistrBarev } from './barvy';
import { rokZData } from './format';
import { bezVerzalek } from './text';

export type Smer = 'vydaj' | 'prijem';

/**
 * Název příjemce z registru smluv. Některé zápisy mají místo mezery doslovné
 * „\\n" (zpětné lomítko a n) nebo skutečný konec řádku. Na webu to nemá být
 * vidět, a tak se obojí nahradí mezerou už při načtení.
 */
export function cistyNazev(nazev: string | null | undefined): string {
  if (!nazev) return '';
  return nazev.replace(/\\+n/g, ' ').replace(/[\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

/** Název příjemce tak, jak se ukazuje v nadpisech: bez verzálek a bez mezery před čárkou. */
export const hezkyNazev = (nazev: string) => bezVerzalek(nazev).replace(/\s+,/g, ',');

/** Role příjemce slovy. */
export const roleSlovo = (smer: string) =>
  smer === 'prijem' ? 'odběratel' : smer === 'neurcen' ? 'směr peněz neurčen' : 'dodavatel';

/** Agregace protistran s uklizenými názvy. Klíč do adresy zůstává stejný jako v datech. */
export function nactiProtistranyCiste(): Nacteno<AgregaceProtistran> {
  const v = nactiProtistrany();
  if (v.stav !== 'ok') return v;
  return {
    ...v,
    data: {
      ...v.data,
      protistrany: (v.data.protistrany ?? []).map((p) => ({ ...p, nazev: cistyNazev(p.nazev) })),
    },
  };
}

/** Jednotlivé smlouvy s uklizenými názvy protistran. */
export function nactiSmlouvyCiste(): Nacteno<SmlouvySubjektu[]> {
  const v = nactiSmlouvy();
  if (v.stav !== 'ok' || !Array.isArray(v.data)) return v;
  return {
    ...v,
    data: v.data.map((soubor) => ({
      ...soubor,
      smlouvy: (soubor?.smlouvy ?? []).map((s) => ({ ...s, protistrana: cistyNazev(s.protistrana) || s.protistrana })),
    })),
  };
}

/**
 * Směr smlouvy tak, jak ho počítá agregace: smlouva, u které zdroj směr
 * peněz nedokládá, patří do „neurčen" a do výdajů ani příjmů nevstupuje.
 */
export function smerSmlouvy(s: Pick<Smlouva, 'smer'> & { smer_jistota?: string | null }): string {
  return s.smer_jistota === 'neprukazne' ? 'neurcen' : String(s.smer ?? '');
}

/** Klíč, pod kterým se smlouvy protistrany počítají. Bez přípony `-2`, `-3` z adresy stránky. */
export const zakladniKlic = (p: Pick<Protistrana, 'ico' | 'nazev'>) => klicZ(p.ico, p.nazev);

/** Texty z dat, které se na webu nesmí ukázat v původní podobě (verzálky, odborné slovo). */
const NAHRADY_TEXTU: [RegExp, string][] = [
  [/Vlastnicky již NEPATŘÍ městu\./g, 'Vlastnicky už městu nepatří.'],
  [/Vlastnicky již NEPATŘÍ městu/g, 'Vlastnicky už městu nepatří'],
  [/\bstatutár(?![\p{L}])/gu, 'člen statutárního orgánu'],
];

export function uhladText(t: string): string {
  return NAHRADY_TEXTU.reduce((acc, [vzor, nahrada]) => acc.replace(vzor, nahrada), t);
}

/** Projde celé schéma a uhladí v něm všechny texty. Původní objekt nechává být. */
export function uhladSchema<T>(v: T): T {
  if (typeof v === 'string') return uhladText(v) as unknown as T;
  if (Array.isArray(v)) return v.map((x) => uhladSchema(x)) as unknown as T;
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, uhladSchema(x)])) as T;
  }
  return v;
}

export const MAX_RADKU_HEATMAPY = 40;

/** Kolik řádků má jedna stránka úplného seznamu protistran (`/penize/seznam`). */
export const RADKU_NA_STRANU = 300;

/**
 * Index počtů smluv.
 *
 * `smery` drží, pro které směry zdroj vůbec nějakou smlouvu obsahoval.
 * Bez toho by se „tenhle směr ve zdroji není" tvářilo jako „nula smluv" —
 * což je přesně ta záměna „nic se nestalo" a „nepodařilo se načíst",
 * které se projekt vyhýbá.
 */
export interface IndexSmluv {
  dostupny: boolean;
  smery: Set<string>;
  poRoce: Map<string, number>;
  poProtistrane: Map<string, number>;
}

const klicRoku = (smer: string, rok: number) => `${smer}|${rok}`;
const klicBunky = (smer: string, klic: string, rok: number) => `${smer}|${klic}|${rok}`;

export function indexujSmlouvy(soubory: SmlouvySubjektu[]): IndexSmluv {
  const poRoce = new Map<string, number>();
  const poProtistrane = new Map<string, number>();
  const smery = new Set<string>();
  let videno = 0;

  for (const soubor of soubory) {
    for (const s of soubor?.smlouvy ?? []) {
      const rok = rokZData(s?.datum);
      if (rok === null) continue;
      videno++;
      const smer = smerSmlouvy(s);
      smery.add(smer);
      poRoce.set(klicRoku(smer, rok), (poRoce.get(klicRoku(smer, rok)) ?? 0) + 1);
      // Klíč se počítá stejně jako v agregaci, aby seděl i u smluv bez IČO.
      const k = klicBunky(smer, klicZ(s.protistrana_ico, cistyNazev(s.protistrana)), rok);
      poProtistrane.set(k, (poProtistrane.get(k) ?? 0) + 1);
    }
  }
  return { dostupny: videno > 0, smery, poRoce, poProtistrane };
}

export function smluvZaRok(index: IndexSmluv, smer: Smer, rok: number): number | null {
  if (!index.dostupny || !index.smery.has(smer)) return null;
  return index.poRoce.get(klicRoku(smer, rok)) ?? 0;
}

export function smluvProtistranyZaRok(
  index: IndexSmluv,
  smer: Smer,
  protistrana: Pick<Protistrana, 'ico' | 'nazev'>,
  rok: number,
): number | null {
  if (!index.dostupny || !index.smery.has(smer)) return null;
  return index.poProtistrane.get(klicBunky(smer, zakladniKlic(protistrana), rok)) ?? 0;
}

/** Roky, které se mají objevit na ose. Chybějící rok uvnitř rozsahu = nula, ne díra. */
export function rokyZProtistran(ps: Protistrana[]): number[] {
  const roky: number[] = [];
  for (const p of ps) {
    for (const k of Object.keys(p.po_letech ?? {})) {
      const r = Number(k);
      if (Number.isFinite(r)) roky.push(r);
    }
    if (Number.isFinite(p.prvni_rok)) roky.push(p.prvni_rok);
    if (Number.isFinite(p.posledni_rok)) roky.push(p.posledni_rok);
  }
  return souvisleRoky(roky);
}

/**
 * Roky pro jeden směr: od prvního do posledního roku, ve kterém je nějaká
 * hodnota smluv. Roky na začátku a na konci bez jediné smlouvy se nekreslí,
 * rok uprostřed řady bez smlouvy zůstává jako nula.
 */
export function rokyZNenuloveHodnoty(ps: Protistrana[]): number[] {
  const roky = rokyZProtistran(ps);
  const maHodnotu = (r: number) => ps.some((p) => vRoce(p, r) !== 0);
  const od = roky.findIndex(maHodnotu);
  if (od === -1) return roky;
  let doo = roky.length - 1;
  while (doo > od && !maHodnotu(roky[doo])) doo--;
  return roky.slice(od, doo + 1);
}

export function vRoce(p: Protistrana, rok: number): number {
  const v = p.po_letech?.[String(rok)];
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

export function podleSmeru(ps: Protistrana[], smer: Smer): Protistrana[] {
  return ps.filter((p) => p.smer === smer);
}

export function celkem(ps: Protistrana[]): number {
  return ps.reduce((s, p) => s + (p.celkem_czk ?? 0), 0);
}

/**
 * Šest největších + „Ostatní". Barvy se berou z registru podle IČO, takže
 * přepnutí pohledu ani filtr nikdy nepřebarví zbylé firmy.
 */
export function serieTop(
  ps: Protistrana[],
  roky: number[],
  registr: RegistrBarev,
): { serie: SerieSkladana[]; pocetOstatnich: number } {
  const serazene = [...ps].sort((a, b) => (b.celkem_czk ?? 0) - (a.celkem_czk ?? 0));
  const top = serazene.filter((p) => registr.sloty.has(p.klic));
  const zbytek = serazene.filter((p) => !registr.sloty.has(p.klic));

  const serie: SerieSkladana[] = top.map((p) => ({
    klic: p.klic,
    nazev: bezVerzalek(p.nazev),
    barva: registr.barva(p.klic),
    hodnoty: roky.map((r) => vRoce(p, r)),
    smluv: p.smluv ?? null,
  }));

  if (zbytek.length > 0) {
    serie.push({
      klic: null,
      nazev: `Ostatní (${zbytek.length})`,
      barva: 'var(--g-ost)',
      hodnoty: roky.map((r) => zbytek.reduce((s, p) => s + vRoce(p, r), 0)),
      smluv: zbytek.reduce((s, p) => s + (p.smluv ?? 0), 0),
    });
  }

  return { serie, pocetOstatnich: zbytek.length };
}

/** Registr barev pro daný směr. Staví se jednou z celé množiny, ne z filtrovaného výřezu. */
export function registrProSmer(ps: Protistrana[], smer: Smer): RegistrBarev {
  return sestavRegistr(podleSmeru(ps, smer).map((p) => ({ ico: p.klic, celkem_czk: p.celkem_czk ?? 0 })));
}

/**
 * Řádky heatmapy: řazeno od protistran s NEJNOVĚJŠÍ smlouvou (DESIGN §3.3),
 * při shodě podle objemu. Dřív se řadilo od roku první smlouvy — jenže tím
 * stály nahoře firmy z devadesátých let a čtenář, kterého zajímá dnešek,
 * musel k současným dodavatelům rolovat na konec.
 * Nula v `hodnoty` znamená „v tom roce žádné peníze" — vykresluje se jako
 * prázdná buňka, ne jako nejsvětlejší krok rampy.
 */
export function radkyHeatmapy(
  ps: Protistrana[],
  roky: number[],
  pocetSmluv?: (protistrana: Protistrana, rok: number) => number | null,
  limit = MAX_RADKU_HEATMAPY,
): {
  radky: RadekHeatmapy[];
  vynechano: number;
} {
  const vybrane = [...ps]
    .sort((a, b) => (b.celkem_czk ?? 0) - (a.celkem_czk ?? 0))
    .slice(0, limit)
    .sort((a, b) => (b.posledni_rok ?? 0) - (a.posledni_rok ?? 0) || (b.celkem_czk ?? 0) - (a.celkem_czk ?? 0));

  return {
    radky: vybrane.map((p) => ({
      klic: p.klic,
      nazev: bezVerzalek(p.nazev),
      hodnoty: roky.map((r) => vRoce(p, r)),
      pocty: pocetSmluv ? roky.map((r) => pocetSmluv(p, r)) : undefined,
      celkem: p.celkem_czk ?? 0,
      smluv: p.smluv ?? 0,
      prvni_rok: p.prvni_rok ?? roky[0] ?? 0,
      posledni_rok: p.posledni_rok ?? roky[roky.length - 1] ?? 0,
    })),
    vynechano: Math.max(0, ps.length - vybrane.length),
  };
}

/** Převede K-index na stavovou úroveň. Barva jde vždy s textem, nikdy sama. */
export function urovenKindexu(stupen: string | number | null | undefined): {
  uroven: 'dobre' | 'pozor' | 'vazne' | 'neznamo';
  text: string;
} {
  if (stupen === null || stupen === undefined || stupen === '') {
    return { uroven: 'neznamo', text: 'hodnocení není v datech' };
  }
  const s = String(stupen).trim().toUpperCase();
  if (s === 'A' || s === 'B') return { uroven: 'dobre', text: 'nízké riziko' };
  if (s === 'C') return { uroven: 'pozor', text: 'zvýšené riziko' };
  if (s === 'D' || s === 'E' || s === 'F') return { uroven: 'vazne', text: 'vysoké riziko' };
  return { uroven: 'neznamo', text: 'stupeň mimo škálu A–F' };
}
