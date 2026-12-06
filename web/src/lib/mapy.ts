/**
 * Mapy jako SVG generované při buildu (web/DESIGN.md §3.6).
 *
 * Žádná mapová knihovna. Geometrie je při buildu známá, takže runtime
 * knihovna by jen přidala závislost a zpomalila stránku. Barvy jsou CSS
 * tokeny, aby jeden vygenerovaný SVG obsloužil světlý i tmavý režim.
 *
 * Podkladová mapa (`podklad: true`) jsou dlaždice OpenStreetMap jako
 * obyčejné `<image>` pod vrstvami. Projekce je v obou případech Web Mercator,
 * takže dlaždice sedí na vrstvy bez přepočtu. Adresy dlaždic jsou v
 * `data-href` a prohlížeč je stáhne, až když je mapa vidět (skript
 * v `MapaKarta.astro`). Bez JavaScriptu je mapa bez podkladu, vrstvy fungují.
 *
 * Souřadnice se převádějí do jednotné projekce (Web Mercator, EPSG:3857) při
 * buildu. Výřez se počítá ze VŠECH vrstev, i vypnutých — jinak by zapnutí
 * vrstvy mapu posunulo a čtenář by ztratil orientaci.
 *
 * Past volební mapy (§3.6) tenhle soubor neřeší sám: barví se plocha, ale volí
 * lidé. Proto komponenta `MapaKarta.astro` odmítne vykreslit mapu bez
 * doprovodného grafu nebo tabulky s absolutními počty.
 */
import { escSvg, tipAtribut, type LegendaPolozka, type TipRadek, type Tabulka } from './grafy';
import { cssKrokRampy, KROKU_RAMPY } from './barvy';
import { jeObjekt, type Zaznam } from './tolerantni';

/* ────────────────────────────  Geometrie  ──────────────────────────── */

export type Druh = 'plocha' | 'linie' | 'bod';

/** Jeden vykreslitelný tvar. U plochy je `prstence[0]` obrys a další jsou díry. */
export interface Tvar {
  druh: Druh;
  prstence: [number, number][][];
}

const MAX_HLOUBKA = 6;

/**
 * Rozloží GeoJSON geometrii na tvary. Zvládne Point, MultiPoint, LineString,
 * MultiLineString, Polygon, MultiPolygon i GeometryCollection. Cokoliv jiného
 * se tiše vynechá — mapa radši ukáže míň, než aby build spadl na neznámém typu.
 */
export function tvaryZGeometrie(g: unknown, hloubka = 0): Tvar[] {
  if (!jeObjekt(g) || hloubka > MAX_HLOUBKA) return [];
  const typ = typeof g.type === 'string' ? g.type : '';
  const c = g.coordinates;

  switch (typ) {
    case 'Point':
      return bod(c) ? [{ druh: 'bod', prstence: [[bod(c) as [number, number]]] }] : [];
    case 'MultiPoint':
      return (Array.isArray(c) ? c : [])
        .map(bod)
        .filter((b): b is [number, number] => b !== null)
        .map((b) => ({ druh: 'bod' as const, prstence: [[b]] }));
    case 'LineString': {
      const l = prstenec(c);
      return l.length > 1 ? [{ druh: 'linie', prstence: [l] }] : [];
    }
    case 'MultiLineString':
      return (Array.isArray(c) ? c : [])
        .map(prstenec)
        .filter((l) => l.length > 1)
        .map((l) => ({ druh: 'linie' as const, prstence: [l] }));
    case 'Polygon': {
      const p = (Array.isArray(c) ? c : []).map(prstenec).filter((r) => r.length > 2);
      return p.length > 0 ? [{ druh: 'plocha', prstence: p }] : [];
    }
    case 'MultiPolygon':
      return (Array.isArray(c) ? c : [])
        .map((poly) => (Array.isArray(poly) ? poly.map(prstenec).filter((r) => r.length > 2) : []))
        .filter((p) => p.length > 0)
        .map((p) => ({ druh: 'plocha' as const, prstence: p }));
    case 'GeometryCollection': {
      const geometrie = Array.isArray(g.geometries) ? g.geometries : [];
      return geometrie.flatMap((x) => tvaryZGeometrie(x, hloubka + 1));
    }
    default:
      return [];
  }
}

function bod(v: unknown): [number, number] | null {
  if (!Array.isArray(v) || v.length < 2) return null;
  const lon = Number(v[0]);
  const lat = Number(v[1]);
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
  if (Math.abs(lon) > 180 || Math.abs(lat) > 90) return null;
  return [lon, lat];
}

function prstenec(v: unknown): [number, number][] {
  if (!Array.isArray(v)) return [];
  return v.map(bod).filter((b): b is [number, number] => b !== null);
}

/**
 * Souřadnice z volného zápisu, který GeoJSON není: `lat`/`lon`, `x`/`y`,
 * `souradnice: [lon, lat]` nebo `wgs84`. Používá se u památek, kde bod bývá
 * uvedený přímo u záznamu, ne jako GeoJSON.
 */
export function bodZeZaznamu(z: Zaznam | null | undefined): [number, number] | null {
  if (!z) return null;
  const par = (a: unknown, b: unknown): [number, number] | null => {
    const x = Number(a);
    const y = Number(b);
    return Number.isFinite(x) && Number.isFinite(y) ? bod([x, y]) : null;
  };

  for (const k of ['souradnice', 'coordinates', 'wgs84', 'pozice', 'bod']) {
    const v = z[k];
    const b = bod(v);
    if (b) return b;
    if (jeObjekt(v)) {
      const vn = par(v.lon ?? v.lng ?? v.x ?? v.e, v.lat ?? v.y ?? v.n);
      if (vn) return vn;
    }
  }
  const lat = z.lat ?? z.latitude ?? z.sirka ?? z.y;
  const lon = z.lon ?? z.lng ?? z.longitude ?? z.delka ?? z.x;
  return par(lon, lat);
}

/* ────────────────────────────  Projekce  ───────────────────────────── */

const R_ZEME = 6378137;

/** Web Mercator (EPSG:3857). `y` je otočené, aby sever byl v SVG nahoře. */
function mercator(lon: number, lat: number): { x: number; y: number } {
  const la = Math.max(-85.05112878, Math.min(85.05112878, lat));
  return {
    x: R_ZEME * ((lon * Math.PI) / 180),
    y: -R_ZEME * Math.log(Math.tan(Math.PI / 4 + ((la * Math.PI) / 180) / 2)),
  };
}

interface Vyrez {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  /** Zeměpisná šířka středu — pro měřítko. */
  stredLat: number;
}

/* ─────────────────────────  Vrstvy a prvky  ────────────────────────── */

export interface PrvekMapy {
  id: string;
  nazev: string;
  tvary: Tvar[];
  /** CSS výraz barvy, např. `var(--g1)` nebo `var(--r5)`. */
  barva: string;
  /** `true` u prvku, o kterém data hodnotu nemají — kreslí se jako „bez dat". */
  bezDat?: boolean;
  odkaz?: string | null;
  tip: TipRadek[];
  /** Věta do `title` a pro odečítač. */
  popis: string;
}

export interface VrstvaMapy {
  klic: string;
  nazev: string;
  popis?: string;
  druh: Druh;
  prvky: PrvekMapy[];
  /** Zapnutá při načtení stránky. */
  zapnuta: boolean;
  /**
   * Vrstva s tisíci prvky se kreslí „nalehko": bez tooltipu a bez obalu,
   * jen tvar s `<title>`. U 2 500 adresních míst by plná verze přidala
   * megabajty HTML. Obsah nesou `<title>` a tabulka pod mapou.
   */
  bezTooltipu?: boolean;
  /**
   * Body vrstvy kreslené nalehko nejdou do SVG, ale do JSON ostrůvku
   * (`Mapa.naVyzadani`), a skript je nakreslí až při zapnutí vrstvy. U 2 500
   * adresních míst to ušetří přes 200 kB HTML. Platí jen pro body s `bezTooltipu`.
   */
  naVyzadani?: boolean;
  /**
   * Poloprůhledná výplň. Patří vrstvám, které se navzájem překrývají (ochranná
   * území, katastry) — bez ní by největší polygon všechno pod sebou schoval.
   * U choroplethu se NEPOUŽÍVÁ: prosvítající pozadí by posunulo barvu a rozbilo
   * ověřenou škálu.
   */
  pruhledna?: boolean;
  legenda: LegendaPolozka[];
  /** Odkud data pocházejí — u map povinné (§3.6). */
  zdroj: string;
  licence: string | null;
  /** Povinný tabulkový pohled na tuhle vrstvu. */
  tabulka: Tabulka;
}

export interface Mapa {
  svg: string;
  sirka: number;
  vyska: number;
  /** Prázdná mapa = žádný prvek neměl použitelnou geometrii. */
  prazdna: boolean;
  /** Kolik prvků se nevykreslilo, protože jim chyběla geometrie. */
  bezGeometrie: number;
  poznamky: string[];
  /** Výřezy k přepínání. Prázdné, když má mapa jen jeden. */
  pohledy: PohledSvg[];
  /** Mapa má podklad z dlaždic OpenStreetMap (u něj je povinné uvést autory). */
  podklad: boolean;
  /**
   * Body vrstev kreslených až na vyžádání: klíč vrstvy → JSON
   * `{ p: společný začátek popisu, k: společný konec, b: [[x, y, prostředek], …] }`.
   */
  naVyzadani: Record<string, string>;
}

/** Ohraničení v zeměpisných souřadnicích (WGS-84). */
export interface Ohraniceni {
  zapad: number;
  jih: number;
  vychod: number;
  sever: number;
}

/** Výřez mapy. Mezi výřezy čtenář přepíná (např. „Centrum“ a „Celé město“). */
export interface PohledMapy {
  klic: string;
  nazev: string;
  ohraniceni: Ohraniceni;
}

/** Hotový pohled: `viewBox` v souřadnicích SVG a kolikrát je větší než výchozí. */
export interface PohledSvg {
  klic: string;
  nazev: string;
  viewBox: string;
  /** Šířka výřezu / šířka výchozího výřezu. Výchozí pohled má 1. */
  pomer: number;
}

interface Nastaveni {
  sirka?: number;
  maxVyska?: number;
  /** Popis celé mapy pro odečítač. */
  popis: string;
  /**
   * Výřezy mapy. První je výchozí a určuje souřadnice SVG, další se zapínají
   * změnou `viewBox`. Tvary, které neleží v žádném výřezu, se nekreslí
   * (u statku UNESCO by jinak stránka nesla i Karlovy Vary). Bez pohledů se
   * výřez spočítá ze všech vrstev.
   */
  pohledy?: PohledMapy[];
  /** Podkladová mapa z dlaždic OpenStreetMap (načítá je až prohlížeč). */
  podklad?: boolean;
}

const OKRAJ = 14;
const POLOMER_ZEME = Math.PI * R_ZEME;
const DLAZDICE_PX = 256;

/**
 * Složí SVG mapu ze všech vrstev. Výřez se počítá i z vypnutých vrstev (nebo
 * se předá v `pohledy`), aby zapnutí vrstvy mapou neposunulo.
 */
export function mapaSvg(vrstvy: VrstvaMapy[], nastaveni: Nastaveni): Mapa {
  const W = nastaveni.sirka ?? 900;
  const maxH = nastaveni.maxVyska ?? 620;

  const pohledy = (nastaveni.pohledy ?? []).filter((p) => platneOhraniceni(p.ohraniceni));
  const vyrez = pohledy.length > 0 ? vyrezZOhraniceni(pohledy[0].ohraniceni) : spocitejVyrez(vrstvy);
  const bezGeometrie = vrstvy.reduce((s, v) => s + v.prvky.filter((p) => p.tvary.length === 0).length, 0);
  const prazdnaMapa: Mapa = {
    svg: '',
    sirka: W,
    vyska: 0,
    prazdna: true,
    bezGeometrie,
    poznamky: [],
    pohledy: [],
    podklad: false,
    naVyzadani: {},
  };

  if (!vyrez) return prazdnaMapa;

  const sirkaGeo = Math.max(1, vyrez.maxX - vyrez.minX);
  const vyskaGeo = Math.max(1, vyrez.maxY - vyrez.minY);

  let plochaW = W - 2 * OKRAJ;
  let plochaH = (plochaW * vyskaGeo) / sirkaGeo;
  if (plochaH > maxH - 2 * OKRAJ) {
    plochaH = maxH - 2 * OKRAJ;
    plochaW = (plochaH * sirkaGeo) / vyskaGeo;
  }
  const H = Math.round(plochaH + 2 * OKRAJ);
  const posunX = OKRAJ + (W - 2 * OKRAJ - plochaW) / 2;
  const meritkoPx = plochaW / sirkaGeo;

  const proj = (lon: number, lat: number): [number, number] => {
    const m = mercator(lon, lat);
    return [posunX + (m.x - vyrez.minX) * meritkoPx, OKRAJ + (m.y - vyrez.minY) * meritkoPx];
  };
  /* Z Mercatoru do souřadnic SVG a zpět (pro dlaždice a výřezy). */
  const doSvgX = (mx: number) => posunX + (mx - vyrez.minX) * meritkoPx;
  const doSvgY = (my: number) => OKRAJ + (my - vyrez.minY) * meritkoPx;
  const zSvgX = (x: number) => vyrez.minX + (x - posunX) / meritkoPx;
  const zSvgY = (y: number) => vyrez.minY + (y - OKRAJ) / meritkoPx;

  /* Výřezy jako viewBox. Každý se roztáhne na poměr stran výchozího, ať se
     při přepnutí nemění výška mapy. */
  const vyrezy = (pohledy.length > 0 ? pohledy : [null]).map((p, i) => {
    if (!p || i === 0) return { klic: p?.klic ?? 'vychozi', nazev: p?.nazev ?? '', x: 0, y: 0, w: W, h: H, lat: vyrez.stredLat };
    const v = vyrezZOhraniceni(p.ohraniceni) as Vyrez;
    let x0 = doSvgX(v.minX);
    let x1 = doSvgX(v.maxX);
    let y0 = doSvgY(v.minY);
    let y1 = doSvgY(v.maxY);
    const okraj = (x1 - x0) * 0.04;
    x0 -= okraj;
    x1 += okraj;
    y0 -= okraj;
    y1 += okraj;
    let w = x1 - x0;
    let h = y1 - y0;
    if (w / h > W / H) {
      const nh = (w * H) / W;
      y0 -= (nh - h) / 2;
      h = nh;
    } else {
      const nw = (h * W) / H;
      x0 -= (nw - w) / 2;
      w = nw;
    }
    return { klic: p.klic, nazev: p.nazev, x: x0, y: y0, w, h, lat: v.stredLat };
  });

  /* Co neleží v žádném výřezu, se nekreslí. */
  const okno =
    pohledy.length > 0
      ? {
          minX: Math.min(...vyrezy.map((v) => v.x)),
          minY: Math.min(...vyrezy.map((v) => v.y)),
          maxX: Math.max(...vyrezy.map((v) => v.x + v.w)),
          maxY: Math.max(...vyrezy.map((v) => v.y + v.h)),
        }
      : null;
  const vOkne = (t: Tvar): boolean => {
    if (!okno) return true;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const prst of t.prstence) {
      for (const [lon, lat] of prst) {
        const [x, y] = proj(lon, lat);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    return maxX >= okno.minX && minX <= okno.maxX && maxY >= okno.minY && minY <= okno.maxY;
  };

  // Plochy vespod, linie nad nimi, body úplně nahoře — jinak by velký polygon
  // překryl body, které na něm leží.
  const poradi: Record<Druh, number> = { plocha: 0, linie: 1, bod: 2 };
  const serazene = [...vrstvy].sort((a, b) => poradi[a.druh] - poradi[b.druh]);

  const casti: string[] = [];
  const naVyzadani: Record<string, string> = {};

  if (nastaveni.podklad) {
    vyrezy.forEach((v, i) => {
      casti.push(dlazdiceSvg(v, i === 0, W, meritkoPx, doSvgX, doSvgY, zSvgX, zSvgY));
    });
  }

  for (const v of serazene) {
    const prvky = v.prvky
      .map((p) => (okno ? { ...p, tvary: p.tvary.filter(vOkne) } : p))
      .filter((p) => p.tvary.length > 0);
    if (prvky.length === 0) continue;
    const vypnuta = v.zapnuta ? '' : ' data-vypnuta="1"';

    if (v.naVyzadani && v.bezTooltipu && v.druh === 'bod') {
      const popisy = prvky.map((p) => p.popis);
      const predpona = spolecnyZacatek(popisy);
      const pripona = spolecnyZacatek(popisy.map((t) => [...t.slice(predpona.length)].reverse().join('')));
      const konec = [...pripona].reverse().join('');
      const body = prvky.flatMap((p) =>
        p.tvary
          .filter((t) => t.druh === 'bod' && t.prstence[0]?.[0])
          .map((t) => {
            const b = t.prstence[0][0];
            const [x, y] = proj(b[0], b[1]);
            return [Math.round(x), Math.round(y), p.popis.slice(predpona.length, p.popis.length - konec.length)];
          }),
      );
      naVyzadani[v.klic] = JSON.stringify({ p: predpona, k: konec, b: body });
      casti.push(
        `<g fill="${prvky[0]?.barva ?? 'var(--g-ost)'}" class="mapa-vrstva mapa-vrstva--nalehko" data-vrstva="${escSvg(v.klic)}" data-na-vyzadani="1"${vypnuta}></g>`,
      );
      continue;
    }

    const obsah: string[] = [];
    for (const p of prvky) {
      obsah.push(prvekSvg(p, v.druh, proj, v.bezTooltipu === true, v.pruhledna === true, pohledy.length > 0 ? HRUBE : JEMNE));
    }
    // Barva vrstvy kreslené nalehko sedí na skupině, ne na každém prvku.
    const barvaSkupiny = v.bezTooltipu ? ` fill="${prvky[0]?.barva ?? 'var(--g-ost)'}" class="mapa-vrstva mapa-vrstva--nalehko"` : ' class="mapa-vrstva"';
    casti.push(`<g${barvaSkupiny} data-vrstva="${escSvg(v.klic)}"${vypnuta}>${obsah.join('')}</g>`);
  }

  vyrezy.forEach((v, i) => {
    const k = v.w / W;
    const skryty = i === 0 ? '' : ' data-vypnuta="1"';
    casti.push(
      `<g class="mapa-meritko" data-pohled="${escSvg(v.klic)}"${skryty} aria-hidden="true">` +
        meritkoSvg(v.lat, meritkoPx / k, v.x + OKRAJ * k, v.y + v.h - 10 * k, k) +
        '</g>',
    );
  });

  const svg =
    `<svg class="graf-svg mapa-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" ` +
    `preserveAspectRatio="xMidYMid meet" role="group" aria-label="${escSvg(nastaveni.popis)}">` +
    casti.join('') +
    '</svg>';

  return {
    svg,
    sirka: W,
    vyska: H,
    prazdna: false,
    bezGeometrie,
    poznamky: [],
    pohledy:
      vyrezy.length > 1
        ? vyrezy.map((v) => ({
            klic: v.klic,
            nazev: v.nazev,
            viewBox: `${v.x.toFixed(1)} ${v.y.toFixed(1)} ${v.w.toFixed(1)} ${v.h.toFixed(1)}`,
            pomer: Math.round((v.w / W) * 1000) / 1000,
          }))
        : [],
    podklad: nastaveni.podklad === true,
    naVyzadani,
  };
}

function spocitejVyrez(vrstvy: VrstvaMapy[]): Vyrez | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  for (const v of vrstvy) {
    for (const p of v.prvky) {
      for (const t of p.tvary) {
        for (const prst of t.prstence) {
          for (const [lon, lat] of prst) {
            const m = mercator(lon, lat);
            if (m.x < minX) minX = m.x;
            if (m.x > maxX) maxX = m.x;
            if (m.y < minY) minY = m.y;
            if (m.y > maxY) maxY = m.y;
            if (lat < minLat) minLat = lat;
            if (lat > maxLat) maxLat = lat;
          }
        }
      }
    }
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;

  // Jediný bod nebo svislá čára: rozšířit na ~600 m, ať se dá vůbec vykreslit.
  const MIN_ROZSAH = 600 / Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  if (maxX - minX < MIN_ROZSAH) {
    const s = (minX + maxX) / 2;
    minX = s - MIN_ROZSAH / 2;
    maxX = s + MIN_ROZSAH / 2;
  }
  if (maxY - minY < MIN_ROZSAH) {
    const s = (minY + maxY) / 2;
    minY = s - MIN_ROZSAH / 2;
    maxY = s + MIN_ROZSAH / 2;
  }

  return { minX, minY, maxX, maxY, stredLat: (minLat + maxLat) / 2 };
}

function platneOhraniceni(o: Ohraniceni): boolean {
  return [o.zapad, o.jih, o.vychod, o.sever].every(Number.isFinite) && o.vychod > o.zapad && o.sever > o.jih;
}

function vyrezZOhraniceni(o: Ohraniceni): Vyrez | null {
  if (!platneOhraniceni(o)) return null;
  const a = mercator(o.zapad, o.sever);
  const b = mercator(o.vychod, o.jih);
  return { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y, stredLat: (o.jih + o.sever) / 2 };
}

/** Ohraničení všech tvarů v seznamu prvků. `null`, když žádný tvar nemají. */
export function ohraniceniPrvku(prvky: { tvary: Tvar[] }[]): Ohraniceni | null {
  let zapad = Infinity;
  let jih = Infinity;
  let vychod = -Infinity;
  let sever = -Infinity;
  for (const p of prvky) {
    for (const t of p.tvary) {
      for (const prst of t.prstence) {
        for (const [lon, lat] of prst) {
          if (lon < zapad) zapad = lon;
          if (lon > vychod) vychod = lon;
          if (lat < jih) jih = lat;
          if (lat > sever) sever = lat;
        }
      }
    }
  }
  return Number.isFinite(zapad) ? { zapad, jih, vychod, sever } : null;
}

/** Ohraničení rozšířené o `podil` své velikosti na každou stranu. */
export function rozsirOhraniceni(o: Ohraniceni, podil: number): Ohraniceni {
  const dx = (o.vychod - o.zapad) * podil;
  const dy = (o.sever - o.jih) * podil;
  return { zapad: o.zapad - dx, jih: o.jih - dy, vychod: o.vychod + dx, sever: o.sever + dy };
}

function spolecnyZacatek(texty: string[]): string {
  if (texty.length < 2) return '';
  let z = texty[0];
  for (const t of texty) {
    while (z && !t.startsWith(z)) z = z.slice(0, -1);
    if (!z) return '';
  }
  return z;
}

/**
 * Dlaždice OpenStreetMap pro jeden výřez. Úroveň přiblížení se volí tak, aby
 * dlaždice měla na obrazovce zhruba 256 px. Adresa je v `data-href`, ne v
 * `href`: stahuje ji až skript, když je mapa vidět a výřez je zapnutý.
 */
function dlazdiceSvg(
  v: { klic: string; x: number; y: number; w: number; h: number },
  vychozi: boolean,
  W: number,
  meritkoPx: number,
  doSvgX: (mx: number) => number,
  doSvgY: (my: number) => number,
  zSvgX: (x: number) => number,
  zSvgY: (y: number) => number,
): string {
  const pxNaMetr = (meritkoPx * W) / v.w;
  const z = Math.max(0, Math.min(19, Math.round(Math.log2((2 * POLOMER_ZEME * pxNaMetr) / DLAZDICE_PX))));
  const n = 2 ** z;
  const metruDlazdice = (2 * POLOMER_ZEME) / n;
  const ix = (mx: number) => Math.floor((mx + POLOMER_ZEME) / metruDlazdice);
  const x0 = Math.max(0, ix(zSvgX(v.x)));
  const x1 = Math.min(n - 1, ix(zSvgX(v.x + v.w)));
  const y0 = Math.max(0, ix(zSvgY(v.y)));
  const y1 = Math.min(n - 1, ix(zSvgY(v.y + v.h)));
  const strana = metruDlazdice * meritkoPx;
  // Přesah o půl pixelu schová švy mezi dlaždicemi při zaokrouhlení.
  const presah = (0.5 * v.w) / W;

  const obrazky: string[] = [];
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const x = doSvgX(tx * metruDlazdice - POLOMER_ZEME);
      const y = doSvgY(ty * metruDlazdice - POLOMER_ZEME);
      obrazky.push(
        `<image data-href="https://tile.openstreetmap.org/${z}/${tx}/${ty}.png" x="${x.toFixed(2)}" y="${y.toFixed(2)}" ` +
          `width="${(strana + presah).toFixed(2)}" height="${(strana + presah).toFixed(2)}" preserveAspectRatio="none"/>`,
      );
    }
  }
  return `<g class="mapa-podklad" data-pohled="${escSvg(v.klic)}"${vychozi ? '' : ' data-vypnuta="1"'} aria-hidden="true">${obrazky.join('')}</g>`;
}

function prvekSvg(
  p: PrvekMapy,
  druh: Druh,
  proj: (lon: number, lat: number) => [number, number],
  nalehko = false,
  pruhledna = false,
  jemnost: Jemnost = JEMNE,
): string {
  const tridy = ['mapa-prvek', `mapa-prvek--${druh}`];
  if (p.bezDat) tridy.push('mapa-prvek--bez-dat');
  const tridaPlochy = pruhledna ? 'mapa-plocha mapa-plocha--pruhledna' : 'mapa-plocha';

  // U vrstvy kreslené nalehko nese barvu skupina vrstvy, ne každý prvek —
  // u tisíců bodů ušetří opakovaný atribut stovky kilobajtů HTML.
  const vypln = nalehko ? '' : ` fill="${p.barva}"`;

  const telo: string[] = [];
  for (const t of p.tvary) {
    if (t.druh === 'bod') {
      const b = t.prstence[0]?.[0];
      if (!b) continue;
      const [x, y] = proj(b[0], b[1]);
      telo.push(
        nalehko
          ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>`
          : `<circle class="mapa-bod" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5"${vypln}/>`,
      );
    } else if (t.druh === 'linie') {
      const d = cesta(t.prstence, proj, false, jemnost);
      if (d) telo.push(`<path class="mapa-linie" d="${d}"${nalehko ? '' : ` stroke="${p.barva}"`} fill="none"/>`);
    } else {
      const d = cesta(t.prstence, proj, true, jemnost);
      if (d) {
        telo.push(
          p.bezDat
            ? `<path class="mapa-plocha mapa-plocha--bez-dat" d="${d}" fill-rule="evenodd"/>`
            : `<path class="${tridaPlochy}" d="${d}"${vypln} fill-rule="evenodd"/>`,
        );
      }
    }
  }
  if (telo.length === 0) return '';

  // Nalehko: jen tvar s `<title>`, bez tooltipu a bez tříd na každém prvku.
  if (nalehko) {
    return `<g><title>${escSvg(p.popis)}</title>${telo.join('')}</g>`;
  }

  // Prvky jsou mimo pořadí tabulátoru — u stovek polygonů a bodů by z nich byly
  // stovky zastávek. Kompletní data i odkazy nese povinný tabulkový pohled.
  const atributy =
    `${tipAtribut(p.nazev, p.tip, p.bezDat ? undefined : p.barva, false)} tabindex="-1" aria-hidden="true" ` +
    `class="${tridy.join(' ')}"`;
  const vnitrek = `<title>${escSvg(p.popis)}</title>${telo.join('')}`;

  return p.odkaz
    ? `<a href="${escSvg(p.odkaz)}" ${atributy}>${vnitrek}</a>`
    : `<g ${atributy}>${vnitrek}</g>`;
}

/**
 * Jak jemně se kreslí čáry a obrysy. Výchozí: body blíž než 0.35 px se
 * vynechávají a souřadnice mají jedno desetinné místo. Mapa s výřezy
 * (`pohledy`) má výchozí výřez přiblížený, takže stejná geometrie by v HTML
 * zabrala víc místa; tam stačí celé pixely a práh 0.8 px.
 */
interface Jemnost {
  prah: number;
  desetin: number;
}
const JEMNE: Jemnost = { prah: 0.35, desetin: 1 };
const HRUBE: Jemnost = { prah: 0.8, desetin: 0 };

/** Cesta z prstenců. Body blíž než práh se vynechávají — na oko nepoznáte, v HTML ano. */
function cesta(
  prstence: [number, number][][],
  proj: (lon: number, lat: number) => [number, number],
  uzavrit: boolean,
  jemnost: Jemnost = JEMNE,
): string {
  const casti: string[] = [];
  for (const prst of prstence) {
    let posledni: [number, number] | null = null;
    const body: string[] = [];
    for (const [lon, lat] of prst) {
      const [x, y] = proj(lon, lat);
      if (posledni && Math.abs(x - posledni[0]) < jemnost.prah && Math.abs(y - posledni[1]) < jemnost.prah) continue;
      body.push(`${x.toFixed(jemnost.desetin)} ${y.toFixed(jemnost.desetin)}`);
      posledni = [x, y];
    }
    if (body.length < 2) continue;
    casti.push(`M${body.join('L')}${uzavrit ? 'Z' : ''}`);
  }
  return casti.join('');
}

/* ─────────────────────────  Rampa a legendy  ───────────────────────── */

/**
 * Krok sekvenční rampy pro veličinu, která se nemění o řády — účast, podíl
 * hlasů, hustota. `krokRampy()` z `barvy.ts` je logaritmický (částky se liší
 * o řády); na účasti v pásmu 40–65 % by logaritmus splácl všechno do jednoho
 * odstínu.
 */
export function krokRampyLinearni(hodnota: number, min: number, max: number): number {
  if (!(max > min)) return Math.floor(KROKU_RAMPY / 2);
  const t = (hodnota - min) / (max - min);
  return Math.min(KROKU_RAMPY - 1, Math.max(0, Math.round(t * (KROKU_RAMPY - 1))));
}

/**
 * Legenda sekvenční rampy s vlastními popisky krajů. Políčko „bez dat" je
 * oddělené — plocha bez údaje se nesmí splést s nejnižším krokem rampy.
 */
export function legendaRampyObecna(od: string, doo: string, bezDat = 'bez údaje'): LegendaPolozka[] {
  const polozky: LegendaPolozka[] = [{ nazev: bezDat, barva: 'var(--surface-2)', tvar: 'prazdno' }];
  for (let i = 0; i < KROKU_RAMPY; i++) {
    polozky.push({
      nazev: i === 0 ? od : i === KROKU_RAMPY - 1 ? doo : '',
      barva: cssKrokRampy(i),
      tvar: 'ramp',
    });
  }
  return polozky;
}

/**
 * Grafické měřítko. Bez něj mapa neříká, jestli je vidět ulice, nebo okres.
 * `k` je poměr výřezu k výchozímu: o tolik se zvětší písmo a zarážky, aby na
 * obrazovce vypadaly ve všech výřezech stejně.
 */
function meritkoSvg(stredLat: number, meritkoPx: number, x: number, y: number, k = 1): string {
  // V Mercatoru je vzdálenost nadhodnocená o 1/cos(šířka) — zpět na metry v terénu.
  const metryNaPx = Math.cos((stredLat * Math.PI) / 180) / meritkoPx;
  const cil = 120 * metryNaPx;
  const exp = Math.floor(Math.log10(Math.max(1, cil)));
  const zaklad = 10 ** exp;
  const podil = cil / zaklad;
  const delkaM = (podil >= 5 ? 5 : podil >= 2 ? 2 : 1) * zaklad;
  const px = (delkaM / metryNaPx) * k;
  const popisek = delkaM >= 1000 ? `${(delkaM / 1000).toLocaleString('cs-CZ')} km` : `${delkaM} m`;
  const f = (n: number) => String(Math.round(n * 10) / 10);
  const pismo = k === 1 ? '' : ` style="font-size:${f(12 * k)}px"`;

  return (
    `<line x1="${f(x)}" y1="${f(y)}" x2="${f(x + px)}" y2="${f(y)}"/>` +
    `<line x1="${f(x)}" y1="${f(y - 4 * k)}" x2="${f(x)}" y2="${f(y + 4 * k)}"/>` +
    `<line x1="${f(x + px)}" y1="${f(y - 4 * k)}" x2="${f(x + px)}" y2="${f(y + 4 * k)}"/>` +
    `<text class="g-popisek" x="${f(x + px + 8 * k)}" y="${f(y + 4 * k)}"${pismo}>${escSvg(popisek)}</text>`
  );
}
