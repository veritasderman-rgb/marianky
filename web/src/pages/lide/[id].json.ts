/**
 * Celá hlasovací historie osoby jako JSON. Profil `/lide/{id}` v HTML nese jen
 * výběr, zbytek se z tohoto souboru načte na kliknutí.
 */
import type { APIRoute } from 'astro';
import { jednou } from '../../lib/cache';
import { nactiHlasovani, nactiLidi } from '../../lib/data';
import { zplostiHlasovani } from '../../lib/prehledy';
import { historieOsoby, nazvyTemat } from '../../lib/historie_osoby';

export function getStaticPaths() {
  const { data: lide } = jednou('lide', nactiLidi);
  const { data: soubory } = jednou('hlasovani', nactiHlasovani);
  const hlasovani = jednou('hlasovani-ploche', () => zplostiHlasovani(soubory ?? []));
  const ids = new Set<string>((lide ?? []).map((o) => o.id).filter(Boolean));
  for (const h of hlasovani) for (const j of h.jmenovite) if (j.osoba_id) ids.add(j.osoba_id);
  // Soubor vznikne jen těm, kdo mají co načítat.
  return [...ids]
    .filter((id) => historieOsoby(id).vse.length > 0)
    .map((id) => ({ params: { id } }));
}

export const GET: APIRoute = ({ params }) => {
  const h = historieOsoby(params.id as string);
  const telo = JSON.stringify({ temata: nazvyTemat(h.vse), sVazbou: h.sVazbou, radky: h.vse });
  return new Response(telo, { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
