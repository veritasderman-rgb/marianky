/**
 * Zprávy — krátké články, které z dat projektu skládá jazykový model
 * (`pipeline/zpravy*.py`) a které se vydávají po jednom za den.
 *
 * CO SE NA WEBU SMÍ OBJEVIT
 * Jen to, co je v `zpravy/vydano.json`. Soubor článku v `zpravy/clanky/`
 * může existovat dřív, než je vydaný (je vygenerovaný, čeká na svůj den),
 * a web ho nesmí ukázat — ani v seznamu, ani jako stránku, ani v RSS, ani
 * ve vyhledávání. Proto se články nenačítají procházením adresáře: loader
 * jde od rejstříku vydaných a k souboru sáhne jen pro jeho `id`.
 *
 * DATUM ČLÁNKU
 * Zobrazuje se `vydano` z rejstříku (kdy zpráva vyšla), ne `zverejnit`
 * z článku (kdy měla vyjít). Rejstřík drží čas v UTC, čtenář žije
 * v Praze — den se proto počítá v pásmu Europe/Prague, jinak by zpráva
 * vydaná v 0:30 místního času nesla datum předchozího dne.
 *
 * ČTENÍ JE TOLERANTNÍ
 * Neznámá pole se ignorují. Vadný článek shodí jen sám sebe: skončí
 * v `nenactene` a stránky o tom řeknou nahlas, ostatní zprávy vyjdou.
 */
import fs from 'node:fs';
import path from 'node:path';
import { KOREN_DAT, nactiJson, type Nacteno, type Tag } from './data';
import { datum as fmtDatum, datumVolne } from './format';
import { esc } from './polozka_hlasovani';

export type DruhZpravy = 'smlouva' | 'zpravodaj' | 'usneseni' | 'archiv';

export interface Odstavec {
  mezititulek: string | null;
  text: string;
}

export interface Fakt {
  popis: string;
  hodnota: string;
  /** Relativní cesta na webu, absolutní http(s) adresa, nebo `null`. */
  url: string | null;
}

export interface Zdroj {
  nazev: string;
  url: string;
}

/** Plné znění dokumentu pod článkem (např. vyjádření úřadu), doslova ze zdroje. */
export interface Priloha {
  nadpis: string;
  odstavce: string[];
}

export interface Zprava {
  id: string;
  typ: DruhZpravy | string;
  titulek: string;
  perex: string;
  odstavce: Odstavec[];
  fakta: Fakt[];
  zdroje: Zdroj[];
  priloha: Priloha | null;
  /** Id tagů z `config/tagy.json`. Neznámé se zahazují až při zobrazení. */
  temata: string[];
  /** Okamžik vydání z rejstříku (ISO). */
  vydano: string;
  /** Den vydání v pásmu Europe/Prague, `RRRR-MM-DD`. */
  den: string;
}

export interface ZpravyNactene extends Nacteno<Zprava[]> {
  /** Id vydaných zpráv, jejichž soubor chybí nebo je vadný. */
  nenactene: string[];
}

/** Dovolené znaky v `id` — jde z něj cesta k souboru i adresa stránky. */
const PLATNE_ID = /^[a-z0-9][a-z0-9_-]*$/i;

/** Adresy, které na `/zpravy/…` už patří jiné stránce — zpráva s takovým `id` by se s ní srazila. */
const VYHRAZENA_ID = new Set(['tema', 'rss']);

const PRAHA = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Prague',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** `RRRR-MM-DD` v pražském čase, nebo `null`, když to není datum. */
export function denVPraze(iso: string): string | null {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return PRAHA.format(new Date(t));
}

/** „8. prosince 2026" — den vydání česky. */
export function datumVydani(z: Pick<Zprava, 'den'>): string {
  return fmtDatum(z.den);
}

function text(x: unknown): string {
  return typeof x === 'string' ? x.trim() : '';
}

function pole(x: unknown): Record<string, unknown>[] {
  return Array.isArray(x)
    ? x.filter((p): p is Record<string, unknown> => !!p && typeof p === 'object' && !Array.isArray(p))
    : [];
}

/** Z jednoho souboru článku složí zprávu, nebo vrátí `null`, když nemá základ. */
function zeSouboru(id: string, vydano: string, den: string, d: unknown): Zprava | null {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  const o = d as Record<string, unknown>;
  const titulek = text(o.titulek);
  if (!titulek) return null;

  const odstavce: Odstavec[] = pole(o.odstavce)
    .map((p) => ({ mezititulek: text(p.mezititulek) || null, text: text(p.text) }))
    .filter((p) => p.text);

  const fakta: Fakt[] = pole(o.fakta)
    .map((p) => ({ popis: text(p.popis), hodnota: text(p.hodnota), url: text(p.url) || null }))
    .filter((p) => p.popis && p.hodnota);

  const zdroje: Zdroj[] = pole(o.zdroje)
    .map((p) => ({ nazev: text(p.nazev), url: text(p.url) }))
    .filter((p) => p.url);

  const p = o.priloha && typeof o.priloha === 'object' && !Array.isArray(o.priloha)
    ? (o.priloha as Record<string, unknown>)
    : null;
  const prilohaOdstavce = p && Array.isArray(p.odstavce) ? p.odstavce.map(text).filter(Boolean) : [];
  const priloha: Priloha | null = p && text(p.nadpis) && prilohaOdstavce.length
    ? { nadpis: text(p.nadpis), odstavce: prilohaOdstavce }
    : null;

  const temata = Array.isArray(o.temata)
    ? [...new Set(o.temata.filter((t): t is string => typeof t === 'string' && t.length > 0))]
    : [];

  return {
    id,
    typ: text(o.typ),
    titulek,
    perex: text(o.perex),
    odstavce,
    fakta,
    zdroje,
    priloha,
    temata,
    vydano,
    den,
  };
}

/**
 * Načte vydané zprávy, od nejnovější.
 *
 *   chybi — `zpravy/vydano.json` ještě není (první běh se nekonal)
 *   ok    — rejstřík se přečetl; zpráv v něm může být nula
 *   chyba — rejstřík nešel přečíst, nebo není přečtená ani jedna zpráva
 *           z těch, které má
 *
 * Když se jen některé zprávy nepodařilo přečíst, stav zůstává `ok` a jejich
 * id jsou v `nenactene` — zbytek webu nemá trpět kvůli jednomu souboru.
 */
export function nactiZpravy(): ZpravyNactene {
  const rejstrik = nactiJson<{ vydano?: unknown }>('zpravy/vydano.json', {});
  if (rejstrik.stav !== 'ok') return { ...rejstrik, data: [], nenactene: [] };

  const vydane = pole(rejstrik.data?.vydano);
  const ven: Zprava[] = [];
  const nenactene: string[] = [];
  const videno = new Set<string>();

  for (const v of vydane) {
    const id = text(v.id);
    const kdy = text(v.vydano);
    if (!id || !PLATNE_ID.test(id) || VYHRAZENA_ID.has(id.toLowerCase())) {
      nenactene.push(id || '(bez id)');
      continue;
    }
    if (videno.has(id)) continue;
    videno.add(id);

    const den = denVPraze(kdy);
    if (!den) {
      nenactene.push(id);
      continue;
    }

    const relativne = `zpravy/clanky/${id}.json`;
    const n = nactiJson<unknown>(relativne, null);
    const zprava = n.stav === 'ok' ? zeSouboru(id, kdy, den, n.data) : null;
    if (!zprava) {
      nenactene.push(id);
      continue;
    }
    ven.push(zprava);
  }

  /* Nejnovější první; při shodě času podle id, aby pořadí nezáviselo
     na pořadí v souboru. */
  ven.sort((a, b) => Date.parse(b.vydano) - Date.parse(a.vydano) || b.id.localeCompare(a.id));

  if (nenactene.length > 0) {
    console.warn(
      `[mariánky] zprávy: ${nenactene.length} vydaných zpráv se nepodařilo přečíst: ${nenactene.join(', ')}`,
    );
  }

  if (ven.length === 0 && nenactene.length > 0) {
    return {
      stav: 'chyba',
      data: [],
      zdroj: rejstrik.zdroj,
      poznamka: `Vydané zprávy se nepodařilo přečíst: ${nenactene.join(', ')}`,
      nenactene,
    };
  }
  return { stav: 'ok', data: ven, zdroj: rejstrik.zdroj, poznamka: null, nenactene };
}

/** Témata, ve kterých je aspoň jedna vydaná zpráva, s počtem. */
export function pocetPoTematech(zpravy: Zprava[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const z of zpravy) for (const t of z.temata) m.set(t, (m.get(t) ?? 0) + 1);
  return m;
}

/**
 * Výpis po měsících jako hotové kusy HTML pro `CastiPoCastech`.
 *
 * Zpráva vychází denně, takže za rok je jich přes tři sta a v jednom výpisu
 * by byly tisíce uzlů — web se kontroluje na rozpočet uzlů na stránku
 * (`kontrola.py --jen-dom`). Měsíc je přirozená dávka: stránka ukáže tři
 * nejnovější a zbytek se přidá na požádání.
 *
 * Titulky a perexy jsou text napsaný modelem, proto jdou přes `esc()`.
 * Zpravodajská položka je záměrně tatáž, co kreslí `PolozkaZpravy.astro`.
 */
export function mesicniCasti(zpravy: Zprava[], ciselnik: Map<string, Tag>): string[] {
  const poMesicich = new Map<string, Zprava[]>();
  for (const z of zpravy) {
    const m = z.den.slice(0, 7);
    const pole = poMesicich.get(m);
    if (pole) pole.push(z);
    else poMesicich.set(m, [z]);
  }
  return [...poMesicich.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([mesic, pole]) => {
      const polozky = pole
        .map((z) => {
          const temata = z.temata
            .map((t) => ciselnik.get(t))
            .filter((t): t is Tag => Boolean(t))
            .map((t) => `<a class="znacka" href="/zpravy/tema/${esc(t.id)}">${esc(t.nazev)}</a>`)
            .join('');
          return (
            `<li class="polozka polozka--zprava"><div class="polozka__hlava">` +
            `<time datetime="${esc(z.vydano)}">${esc(datumVydani(z))}</time></div>` +
            `<h3 class="polozka__nazev"><a href="/zpravy/${esc(z.id)}">${esc(z.titulek)}</a></h3>` +
            (z.perex ? `<p class="polozka__perex">${esc(z.perex)}</p>` : '') +
            (temata ? `<div class="polozka__meta"><span class="znacky">${temata}</span></div>` : '') +
            `</li>`
          );
        })
        .join('');
      return `<section><h2>${esc(datumVolne(mesic))}</h2><ul class="seznam">${polozky}</ul></section>`;
    });
}

/** Odkaz z faktu nebo zdroje: vnitřní cesta, vnější adresa, nebo nic. */
export function bezpecnyOdkaz(url: string | null | undefined): { href: string; vnejsi: boolean } | null {
  const u = (url ?? '').trim();
  if (!u) return null;
  if (u.startsWith('/') && !u.startsWith('//')) return { href: u, vnejsi: false };
  if (/^https?:\/\//i.test(u)) return { href: u, vnejsi: true };
  return null;
}

/** Absolutní adresa na webu. `site` je `Astro.site`. */
export function absolutne(cesta: string, site: URL | undefined): string {
  return new URL(cesta, site ?? import.meta.env.SITE).href;
}

/* ───────────────────────────────  RSS  ──────────────────────────────── */

/** Escapování pro XML. Titulky a perexy jsou text napsaný modelem. */
export function xml(s: string): string {
  return s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface KanalRss {
  titulek: string;
  popis: string;
  /** Cesta stránky, ke které kanál patří (`/zpravy`). */
  odkaz: string;
  /** Cesta samotného kanálu (`/zpravy/rss.xml`). */
  adresa: string;
  zpravy: Zprava[];
  nazvyTemat: Map<string, string>;
  site: URL | undefined;
}

/** Hotový RSS 2.0 dokument. Odkazy jsou absolutní — čtečka nemá k čemu je vztáhnout. */
export function slozRss(k: KanalRss): string {
  const polozky = k.zpravy.map((z) => {
    const odkaz = absolutne(`/zpravy/${z.id}`, k.site);
    const kategorie = z.temata
      .map((t) => k.nazvyTemat.get(t))
      .filter((n): n is string => Boolean(n))
      .map((n) => `      <category>${xml(n)}</category>`)
      .join('\n');
    return [
      '    <item>',
      `      <title>${xml(z.titulek)}</title>`,
      `      <link>${xml(odkaz)}</link>`,
      `      <guid isPermaLink="true">${xml(odkaz)}</guid>`,
      `      <pubDate>${new Date(z.vydano).toUTCString()}</pubDate>`,
      `      <description>${xml(z.perex || z.titulek)}</description>`,
      kategorie,
      '    </item>',
    ]
      .filter(Boolean)
      .join('\n');
  });

  const posledni = k.zpravy[0] ? new Date(k.zpravy[0].vydano).toUTCString() : null;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${xml(k.titulek)}</title>`,
    `    <link>${xml(absolutne(k.odkaz, k.site))}</link>`,
    `    <description>${xml(k.popis)}</description>`,
    '    <language>cs</language>',
    posledni ? `    <lastBuildDate>${posledni}</lastBuildDate>` : '',
    `    <atom:link href="${xml(absolutne(k.adresa, k.site))}" rel="self" type="application/rss+xml" />`,
    ...polozky,
    '  </channel>',
    '</rss>',
    '',
  ]
    .filter((r) => r !== '')
    .join('\n');
}

/** Zpráva, která čeká na schválení v redakci (stránka `/redakce`). */
export interface CekajiciZprava extends Zprava {
  /** Den, na který je zpráva naplánovaná (`RRRR-MM-DD`). */
  zverejnit: string;
  /** Krátká verze pro Facebook, jak půjde ven. */
  facebook: string;
}

/**
 * Zprávy s `kontrola.korektura: "ceka"`, které ještě nevyšly. Vydávání je
 * nepustí ven, dokud je někdo na stránce `/redakce` neschválí.
 */
export function nactiCekajici(): CekajiciZprava[] {
  const rejstrik = nactiJson<{ vydano?: unknown }>('zpravy/vydano.json', {});
  const venku = new Set(pole(rejstrik.data?.vydano).map((v) => text(v.id)));
  const adresar = path.join(KOREN_DAT, 'zpravy', 'clanky');
  let soubory: string[] = [];
  try {
    soubory = fs.readdirSync(adresar).filter((f) => f.endsWith('.json'));
  } catch {
    return [];
  }
  const ven: CekajiciZprava[] = [];
  for (const f of soubory) {
    const id = f.slice(0, -'.json'.length);
    if (!PLATNE_ID.test(id) || venku.has(id)) continue;
    const n = nactiJson<Record<string, unknown> | null>(`zpravy/clanky/${f}`, null);
    if (n.stav !== 'ok' || !n.data) continue;
    const kontrola = (n.data.kontrola ?? {}) as Record<string, unknown>;
    if (kontrola.korektura !== 'ceka') continue;
    const zverejnit = text(n.data.zverejnit);
    const z = zeSouboru(id, zverejnit, zverejnit, n.data);
    if (!z) continue;
    const kratce = (n.data.kratce ?? {}) as Record<string, unknown>;
    ven.push({ ...z, zverejnit, facebook: text(kratce.facebook) });
  }
  return ven.sort((a, b) => a.zverejnit.localeCompare(b.zverejnit) || a.id.localeCompare(b.id));
}
