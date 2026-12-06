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
import type { Clanek, CisloZpravodaje } from './data';
import { cislo, sklonuj } from './format';

const TIRAZ = /Titulní fotografie|Vydalo:|Evidováno pod/;

export function jeTitulka(a: Clanek): boolean {
  return a.strana === 1 && TIRAZ.test(a.text ?? '');
}

/** Rubrika k zobrazení. Titulní strana má vlastní. */
export function rubrikaClanku(a: Clanek): string {
  return jeTitulka(a) ? 'Titulní strana' : (a.rubrika ?? 'Bez rubriky');
}

const NENI_HLAVNI = /kri[zž]ovk|sudoku|inzer|kde je zpravodaj|kulturní přehled/i;

function klic(nadpis: string): string {
  return nadpis.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/**
 * Tři hlavní titulky čísla: titulní příběh a pak nejdelší články.
 * Jde o délku textu z dat, nic se nehodnotí. Vrací se v pořadí stránek.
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
  if (titulka && titulka.nadpis.length >= 12) vezmi(titulka);

  const dalsi = clanky
    .filter((a) => !jeTitulka(a) && a.nadpis.length >= 12 && !NENI_HLAVNI.test(`${a.rubrika ?? ''} ${a.nadpis}`))
    .sort((a, b) => (b.text?.length ?? 0) - (a.text?.length ?? 0));
  for (const a of dalsi) vezmi(a);

  return vybrane.sort((a, b) => (a.strana ?? 0) - (b.strana ?? 0)).map((a) => a.nadpis);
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
