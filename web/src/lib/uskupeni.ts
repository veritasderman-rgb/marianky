/* Jen pro build (čte data z disku) — nesmí se importovat z klientských skriptů. */
/**
 * Uskupení člověka pro štítek u jména.
 *
 * PROČ TO JE ZVLÁŠŤ: uskupení nesedí v jednom souboru. `lide/osobnosti.json`
 * ho vede jen u části lidí a jeho původ se mění, web města ho píše do
 * `mesto/zastupitele.json` a `mesto/rada.json` a výsledky voleb od ČSÚ nesou
 * kandidátní listinu. Kdo četl jen první soubor, měl u některých zastupitelů
 * štítek prázdný, i když ho jiný soubor v datech znal.
 *
 * Pořadí zdrojů, první neprázdný vyhrává:
 *   1. web města (zastupitelstvo), tedy to, co město uvádí dnes,
 *   2. web města (rada),
 *   3. `osobnosti.json`,
 *   4. kandidátní listina z posledních voleb, ve kterých byl člověk zvolen.
 * Nic se nedomýšlí: bez záznamu v žádném zdroji je výsledek `null`.
 */
import { jednou } from './cache';
import { nactiJson, nactiLidi } from './data';
import { nactiZastupitele } from './volby';

type Zaznam = Record<string, unknown>;

function seznam(v: unknown, klic: string): Zaznam[] {
  if (!v || typeof v !== 'object') return [];
  const s = (v as Zaznam)[klic];
  return Array.isArray(s) ? (s.filter((x) => x && typeof x === 'object') as Zaznam[]) : [];
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

function postav(): Map<string, string> {
  const ven = new Map<string, string>();
  const dopln = (id: string | null, uskupeni: string | null) => {
    if (id && uskupeni && !ven.has(id)) ven.set(id, uskupeni);
  };

  for (const z of seznam(nactiJson<unknown>('mesto/zastupitele.json', {}).data, 'zastupitele')) {
    dopln(text(z.id), text(z.uskupeni));
  }
  for (const z of seznam(nactiJson<unknown>('mesto/rada.json', {}).data, 'clenove')) {
    dopln(text(z.id), text(z.uskupeni));
  }
  for (const o of nactiLidi().data ?? []) dopln(o.id ?? null, text(o.strana));

  const nejnovejsi = new Map<string, { rok: number; strana: string }>();
  for (const z of nactiZastupitele().data) {
    const id = z.osoba_id;
    if (!id || !z.strana || ven.has(id)) continue;
    const rok = z.rok ?? 0;
    const dosavadni = nejnovejsi.get(id);
    if (!dosavadni || rok >= dosavadni.rok) nejnovejsi.set(id, { rok, strana: z.strana });
  }
  for (const [id, x] of nejnovejsi) ven.set(id, x.strana);
  return ven;
}

/** Uskupení člověka, nebo `null`, když ho žádný zdroj neuvádí. */
export function uskupeniOsoby(id: string | null | undefined): string | null {
  if (!id) return null;
  return jednou('uskupeni-osob', postav).get(id) ?? null;
}
