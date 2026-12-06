/**
 * Data hlasování pro načtení na kliknutí.
 *
 *   /hlasovani/data/sporna.json  všechna sporná hlasování
 *   /hlasovani/data/2024.json    všechna hlasování jednoho roku
 *
 * Stránky hlasování vysázejí do HTML jen sporná hlasování (nebo první
 * stránku z nich). Když čtenář zapne jednomyslná hlasování nebo filtruje,
 * seznam si stáhne potřebný soubor. Stránka tak zůstane pod 500 kB.
 */
import type { APIRoute } from 'astro';
import { podkladyHlasovani, souborHlasovani } from '../_data';

export function getStaticPaths() {
  const { roky } = podkladyHlasovani();
  return [{ params: { soubor: 'sporna' } }, ...roky.map((r) => ({ params: { soubor: String(r) } }))];
}

export const GET: APIRoute = ({ params }) => {
  const { polozky, sporna } = podkladyHlasovani();
  const vyber = params.soubor === 'sporna' ? sporna : polozky.filter((p) => String(p.rok) === params.soubor);
  return new Response(JSON.stringify(souborHlasovani(vyber)), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
