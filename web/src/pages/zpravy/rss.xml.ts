import type { APIRoute } from 'astro';
import { nactiCiselnikTagu } from '../../lib/data';
import { nactiZpravy, slozRss } from '../../lib/zpravy';

/* Všechny vydané zprávy. Bez jediné vydané je kanál platný a prázdný — čtečka
   se tak nezlobí, že adresa neexistuje, jen zatím nemá co ukázat. */
export const GET: APIRoute = ({ site }) => {
  const nazvy = new Map((nactiCiselnikTagu().data?.tagy ?? []).map((t) => [t.id, t.nazev]));
  const telo = slozRss({
    titulek: 'Zprávy — Naše Mariánky v přehledech',
    popis: 'Krátké zprávy ze smluv, usnesení a zpravodaje Mariánských Lázní. Text sestavuje jazykový model z veřejných dat.',
    odkaz: '/zpravy',
    adresa: '/zpravy/rss.xml',
    zpravy: nactiZpravy().data,
    nazvyTemat: nazvy,
    site,
  });
  return new Response(telo, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
