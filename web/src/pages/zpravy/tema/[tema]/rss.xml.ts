import type { APIRoute } from 'astro';
import { nactiCiselnikTagu } from '../../../../lib/data';
import { nactiZpravy, pocetPoTematech, slozRss, type Zprava } from '../../../../lib/zpravy';

/* Kanál vznikne jen pro téma, které má stránku — tedy se zprávou. */
export async function getStaticPaths() {
  const zpravy = nactiZpravy().data;
  const poctyTemat = pocetPoTematech(zpravy);
  return (nactiCiselnikTagu().data?.tagy ?? [])
    .filter((t) => (poctyTemat.get(t.id) ?? 0) > 0)
    .map((t) => ({
      params: { tema: t.id },
      props: { nazev: t.nazev, popis: t.popis ?? '', zpravy: zpravy.filter((z) => z.temata.includes(t.id)) },
    }));
}

export const GET: APIRoute = ({ site, params, props }) => {
  const { nazev, popis, zpravy } = props as { nazev: string; popis: string; zpravy: Zprava[] };
  const nazvy = new Map((nactiCiselnikTagu().data?.tagy ?? []).map((t) => [t.id, t.nazev]));
  const telo = slozRss({
    titulek: `Zprávy: ${nazev} — Naše Mariánky v přehledech`,
    popis: `Zprávy k tématu ${nazev}.${popis ? ` ${popis}.` : ''} Text sestavuje jazykový model z veřejných dat.`,
    odkaz: `/zpravy/tema/${params.tema}`,
    adresa: `/zpravy/tema/${params.tema}/rss.xml`,
    zpravy,
    nazvyTemat: nazvy,
    site,
  });
  return new Response(telo, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
