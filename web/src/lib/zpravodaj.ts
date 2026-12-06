/**
 * Pomocné funkce pro archiv Městského zpravodaje.
 *
 * Titulní strana se z PDF rozebere jako „článek“ s nadpisem titulního
 * příběhu, ale textem je obsah čísla a tiráž (Vydalo, Evidováno pod,
 * šéfredaktorka). Starší data mají u ní rubriku ze sousední stránky
 * („Křížovka a sudoku“) a v osobách slugy z tiráže. Pipeline to teď dělá
 * správně (`pipeline/clanky.py`), ale PDF nejsou po ruce, takže data
 * neumíme přegenerovat. Web proto titulku pozná a ošetří sám.
 */
import fs from 'node:fs';
import path from 'node:path';
import { KOREN_DAT, type Clanek, type CisloZpravodaje } from './data';
import { cislo, sklonuj } from './format';
import { bezVerzalek } from './text';

/** Den, kdy byl archiv zpravodaje naposledy aktualizován (podle souboru s čísly). */
export function stavArchivu(): string | null {
  try {
    return fs.statSync(path.join(KOREN_DAT, 'zpravodaj', 'cisla.json')).mtime.toISOString().slice(0, 10);
  } catch {
    return null;
  }
}

const TIRAZ = /Titulní fotografie|Vydalo:|Evidováno pod/;

export function jeTitulka(a: Clanek): boolean {
  return a.strana === 1 && TIRAZ.test(a.text ?? '');
}

/** Rubrika k zobrazení. Titulní strana má vlastní. */
export function rubrikaClanku(a: Clanek): string {
  return jeTitulka(a) ? 'Titulní strana' : (a.rubrika ?? 'Bez rubriky');
}

const NENI_HLAVNI = /kri[zž]ovk|sudoku|inzer|kde je zpravodaj|kulturní přehled/i;

/** Obecné rubriky a výzvy, které nejsou titulkem příběhu. */
const OBECNA_RUBRIKA =
  /^(m[eě]stsk[aá] policie informuje|tiskov[aá] zpr[aá]va|m[aá]te z[aá]jem vydat [cč]l[aá]nek|informace z radnice|informace ze škol|p[rř]ehled akc[ií]|pod[eě]kov[aá]n[ií]|cen[ií]k placen[eé] inzerce|z ok[eé]nka m[ií]stostarost[uů]|a tak si tady [zž]ijeme|v[aá][zž]en[ií] spolu?ob[cč]an[eé]|rozhovor|v[yý]pis n[eě]kolika ud[aá]lost[ií]|kultura|sport|společenská kronika)\W*$/i;

/** Záhlaví stránky: „Zprávy z Mariánských Lázní a okolí | ročník 9“. */
const ZAHLAVI = /\|\s*ro[cč]n[ií]k|ro[cč]n[ií]k\s+\d+\s*$|^zpr[aá]vy z mari[aá]nsk/i;

function klic(nadpis: string): string {
  return nadpis.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** Holé jméno bez věty: dvě nebo tři slova, všechna s velkým písmenem („Tomáš Richter“). */
function jeHoleJmeno(nadpis: string): boolean {
  const slova = nadpis.trim().split(/\s+/);
  return slova.length <= 3 && slova.every((w) => /^\p{Lu}/u.test(w));
}

function jeVhodnyTitulek(a: Clanek): boolean {
  const n = a.nadpis.trim();
  if (n.length < 12) return false;
  if (NENI_HLAVNI.test(`${a.rubrika ?? ''} ${n}`)) return false;
  if (OBECNA_RUBRIKA.test(n) || ZAHLAVI.test(n)) return false;
  if (jeHoleJmeno(bezVerzalek(n))) return false;
  return true;
}

/**
 * Tři hlavní titulky čísla: titulní příběh a pak nejdelší články.
 * Jde o délku textu z dat, nic se nehodnotí. Vrací se v pořadí stránek.
 * Titulky psané verzálkami se převedou na běžný zápis. Příliš dlouhé
 * (slepené z více článků) se použijí jen v nouzi.
 */
export function hlavniTitulky(clanky: Clanek[], max = 3): string[] {
  const vybrane: Clanek[] = [];
  const videne = new Set<string>();
  const vezmi = (a: Clanek) => {
    const k = klic(a.nadpis);
    if (!k || videne.has(k) || vybrane.length >= max) return;
    videne.add(k);
    vybrane.push(a);
  };

  const titulka = clanky.find(jeTitulka);
  if (titulka && jeVhodnyTitulek(titulka) && titulka.nadpis.length <= 110) vezmi(titulka);

  const dalsi = clanky
    .filter((a) => !jeTitulka(a) && jeVhodnyTitulek(a))
    .sort((a, b) => (b.text?.length ?? 0) - (a.text?.length ?? 0));
  for (const a of dalsi.filter((x) => x.nadpis.length <= 110)) vezmi(a);
  for (const a of dalsi) vezmi(a);

  return vybrane.sort((a, b) => (a.strana ?? 0) - (b.strana ?? 0)).map((a) => bezVerzalek(a.nadpis.trim()));
}

/** „32 stran · 37 článků“ pro popis. */
export function rozsahCisla(c: CisloZpravodaje, pocetClanku: number): string {
  const casti: string[] = [];
  if (c.stran) casti.push(`${cislo(c.stran)} ${sklonuj(c.stran, 'strana', 'strany', 'stran')}`);
  if (pocetClanku > 0) casti.push(`${cislo(pocetClanku)} ${sklonuj(pocetClanku, 'článek', 'články', 'článků')}`);
  return casti.join(', ');
}

/** Čitelné označení „11/2026“ (u dvojčísel „7–8/2026“). */
export function oznaceniCisla(c: CisloZpravodaje): string {
  const mesic = c.mesic_do && c.mesic_do !== c.mesic ? `${c.mesic}–${c.mesic_do}` : String(c.mesic);
  return `${mesic}/${c.rok}`;
}

/** Konec seznamu: „A, B a C“. */
export function spojTitulky(t: string[]): string {
  if (t.length <= 1) return t.join('');
  return `${t.slice(0, -1).join(', ')} a ${t[t.length - 1]}`;
}
