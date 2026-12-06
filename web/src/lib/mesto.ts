/**
 * „Jak město funguje“ — podklady pro vysvětlující bloky na úvodní stránce:
 * kdo město řídí, které organizace mu patří a které sportovní kluby v něm
 * sídlí.
 *
 * Všechno se čte z dat, která už jiné sekce mají (`mesto/*`, `komise/*`,
 * `diagramy/holding.json`, `firmy/subjekty.json`, agregace registru smluv).
 * Nic se nedopočítává: když soubor chybí, blok se neukáže a stránka to
 * napíše — fixtures tyhle soubory nemají a build s nimi musí projít.
 *
 * SPORTOVNÍ KLUBY JSOU ODVOZENÝ SEZNAM, NE ÚŘEDNÍ
 * Město žádný seznam klubů ani dotací nezveřejňuje strojově. Klub je tu
 * aktivní spolek se sídlem ve městě, který má v ARES zapsanou sportovní
 * činnost (NACE 931). Částka u něj je součet smluv s městem v registru
 * smluv — tedy jen smlouvy nad zákonný limit, ne všechny dotace.
 */
import { nactiJson, type Stav } from './data';

type Zaznam = Record<string, unknown>;
const pole = (v: unknown): Zaznam[] =>
  Array.isArray(v) ? (v.filter((x) => x && typeof x === 'object') as Zaznam[]) : [];
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const cislo = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/* ─────────────────────────────  Kdo řídí město  ───────────────────────────── */

export interface Clovek {
  jmeno: string;
  funkce: string;
  id: string | null;
  uskupeni: string | null;
}

export interface Organ {
  nazev: string;
  url: string | null;
}

export interface Zasedani {
  datum: string;
  cas: string | null;
}

export interface Organigram {
  stav: Stav;
  zastupitelu: number | null;
  radnich: number | null;
  vedeni: Clovek[];
  komise: Organ[];
  vybory: Organ[];
  tajemnik: Clovek | null;
  /** Odbory a útvary úřadu (první úroveň pod úřadem). */
  odbory: string[];
  osobUradu: number | null;
  /** Termíny zasedání zastupitelstva tak, jak je uvádí web města. */
  zasedani: Zasedani[];
}

function clovek(z: Zaznam): Clovek | null {
  const jmeno = text(z.jmeno);
  if (!jmeno) return null;
  return {
    jmeno,
    funkce: text(z.funkce) ?? '',
    id: text(z.id),
    uskupeni: text(z.uskupeni),
  };
}

export function nactiOrganigram(): Organigram {
  const urad = nactiJson<Zaznam>('mesto/urad.json', {});
  const rada = nactiJson<Zaznam>('mesto/rada.json', {});
  const zast = nactiJson<Zaznam>('mesto/zastupitele.json', {});
  const organy = nactiJson<Zaznam>('komise/organy.json', {});

  const vsechnyOrgany = pole(organy.data.organy);
  const organ = (z: Zaznam): Organ | null => {
    const nazev = text(z.nazev);
    return nazev ? { nazev, url: text(z.url) } : null;
  };
  const jeOrgan = (o: Organ | null): o is Organ => o !== null;

  const vedouci = pole(urad.data.vedouci_odboru);
  const tajemnik = vedouci.find((v) => /tajemn/i.test(text(v.funkce) ?? ''));

  const stavy = [urad.stav, rada.stav, zast.stav];
  return {
    stav: stavy.every((s) => s === 'ok') ? 'ok' : stavy.includes('chyba') ? 'chyba' : 'chybi',
    zastupitelu: cislo(zast.data.celkem) ?? (pole(zast.data.zastupitele).length || null),
    radnich: cislo(rada.data.celkem) ?? (pole(rada.data.clenove).length || null),
    vedeni: vedeniMesta(pole(rada.data.clenove), pole(urad.data.vedeni_mesta)),
    komise: vsechnyOrgany.filter((o) => o.druh === 'komise-rady').map(organ).filter(jeOrgan),
    vybory: vsechnyOrgany.filter((o) => o.druh === 'vybor-zastupitelstva').map(organ).filter(jeOrgan),
    tajemnik: tajemnik ? clovek(tajemnik) : null,
    odbory: pole(urad.data.odbory)
      .filter((o) => o.uroven === 1)
      .map((o) => text(o.nazev))
      .filter((n): n is string => n !== null),
    osobUradu: cislo(urad.data.osob_celkem),
    zasedani: pole(zast.data.terminy_zasedani)
      .map((t) => ({ datum: text(t.datum) ?? '', cas: text(t.cas) }))
      .filter((t) => /^\d{4}-\d{2}-\d{2}$/.test(t.datum))
      .sort((a, b) => a.datum.localeCompare(b.datum)),
  };
}

/* ───────────────────────────  Městské organizace  ─────────────────────────── */

export interface Organizace {
  ico: string | null;
  nazev: string;
  smluv: number | null;
}

export interface SkupinaOrganizaci {
  id: string;
  nazev: string;
  popis: string | null;
  organizace: Organizace[];
}

export interface MestskeOrganizace {
  stav: Stav;
  skupiny: SkupinaOrganizaci[];
  celkem: number;
  /** Subjekty, které se sledují, ale městu nepatří (nemocnice). */
  stranou: { nazev: string; poznamka: string | null }[];
}

/** „TECHNICKÝ A DOPRAVNÍ SERVIS, s.r.o. (TDS)“ → čitelný zápis bez křiku. */
function uhladNazev(n: string): string {
  let prvni = true;
  return n
    .split(' ')
    .map((slovo) => {
      const pismena = slovo.replace(/[^\p{L}]/gu, '');
      // Jen slova psaná celá verzálkami; „s.r.o.“ a běžná slova zůstávají.
      if (!pismena || pismena !== pismena.toUpperCase() || pismena === pismena.toLowerCase()) return slovo;
      if (slovo.startsWith('(')) return slovo; // zkratka v závorce: (TDS)
      const bylPrvni = prvni;
      prvni = false;
      if (bylPrvni) return slovo[0] + slovo.slice(1).toLowerCase();
      if (pismena.length >= 2 && pismena.length <= 3) return slovo; // ZŠ, MŠ
      return slovo.toLowerCase();
    })
    .join(' ')
    .replace(/mariánské lázně/g, 'Mariánské Lázně');
}

export function nactiOrganizace(): MestskeOrganizace {
  const h = nactiJson<Zaznam>('diagramy/holding.json', {});
  const skupiny: SkupinaOrganizaci[] = pole(h.data.skupiny)
    .map((s) => ({
      id: text(s.id) ?? '',
      nazev: text(s.nazev) ?? '',
      popis: text(s.popis),
      organizace: pole(s.deti)
        .map((d) => ({
          ico: text(d.id),
          nazev: uhladNazev(text(d.nazev) ?? ''),
          smluv: cislo(d.hodnota),
        }))
        .filter((o) => o.nazev),
    }))
    .filter((s) => s.nazev && s.organizace.length > 0);

  return {
    stav: h.stav === 'ok' && skupiny.length === 0 ? 'chybi' : h.stav,
    skupiny,
    celkem: skupiny.reduce((n, s) => n + s.organizace.length, 0),
    stranou: pole(h.data.stranou)
      .map((s) => ({ nazev: text(s.nazev) ?? '', poznamka: text(s.popisek) }))
      .filter((s) => s.nazev),
  };
}

/* ─────────────────────────────  Sportovní kluby  ──────────────────────────── */

export interface SportovniKlub {
  ico: string;
  nazev: string;
  /** Součet smluv s městem v registru smluv; `null` = žádná smlouva v registru. */
  odMesta: number | null;
  smluv: number | null;
  odRoku: number | null;
  doRoku: number | null;
}

export interface SportovniKluby {
  stav: Stav;
  kluby: SportovniKlub[];
  /** Kolik z nich má s městem smlouvu v registru. */
  seSmlouvou: number;
}

const SPOLKY = new Set(['Spolek', 'Pobočný spolek']);

export function nactiSportovniKluby(): SportovniKluby {
  const s = nactiJson<Zaznam>('firmy/subjekty.json', {});
  const p = nactiJson<Zaznam>('penize/agregace/protistrany.json', {});

  const platby = new Map<string, Zaznam>();
  for (const pr of pole(p.data.protistrany)) {
    const ico = text(pr.ico);
    if (ico && pr.smer === 'vydaj') platby.set(ico, pr);
  }

  const kluby: SportovniKlub[] = [];
  for (const f of pole(s.data.subjekty)) {
    const ico = text(f.ico);
    const nazev = text(f.nazev);
    if (!ico || !nazev || f.stav !== 'aktivni') continue;
    if (!SPOLKY.has(text(f.pravni_forma_nazev) ?? '')) continue;
    const nace = Array.isArray(f.nace_vse) ? f.nace_vse : [f.nace_prevazujici];
    if (!nace.some((n) => typeof n === 'string' && n.startsWith('931'))) continue;
    const pl = platby.get(ico);
    kluby.push({
      ico,
      nazev: nazev.replace(/,?\s*z\.\s?s\.$/i, '').replace(/^"|"$/g, '').trim(),
      odMesta: pl ? cislo(pl.celkem_czk) : null,
      smluv: pl ? cislo(pl.smluv) : null,
      odRoku: pl ? cislo(pl.prvni_rok) : null,
      doRoku: pl ? cislo(pl.posledni_rok) : null,
    });
  }

  kluby.sort((a, b) => (b.odMesta ?? -1) - (a.odMesta ?? -1) || a.nazev.localeCompare(b.nazev, 'cs'));
  return {
    stav: s.stav === 'ok' && kluby.length === 0 ? 'chybi' : s.stav,
    kluby,
    seSmlouvou: kluby.filter((k) => k.odMesta !== null).length,
  };
}

/* Starosta a místostarostové se berou ze stránky rady. Stránky „Vedení
   města“ na webu radnice po volbách zaostávají — v prosinci 2026 na nich
   pořád visel uvolněný radní z minulého období. Když rada chybí, poslouží
   aspoň ony. */
function vedeniMesta(radni: Zaznam[], zUradu: Zaznam[]): Clovek[] {
  const poradi = (f: string): number =>
    /^starost/i.test(f) ? 0 : /^1\./.test(f) ? 1 : /^2\./.test(f) ? 2 : 3;
  const zRady = radni
    .filter((r) => /starost/i.test(text(r.funkce) ?? ''))
    .map(clovek)
    .filter((c): c is Clovek => c !== null)
    .sort((a, b) => poradi(a.funkce ?? '') - poradi(b.funkce ?? ''));
  if (zRady.length > 0) return zRady;
  return zUradu.map(clovek).filter((c): c is Clovek => c !== null);
}
