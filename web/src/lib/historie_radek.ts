/**
 * Řádek hlasovací historie osoby jako HTML.
 *
 * Soubor nic nenačítá z disku, takže ho smí importovat i skript v prohlížeči
 * (tlačítko „Zobrazit všechna hlasování“ skládá řádky z JSON přímo tady).
 * Server ho používá pro první část tabulky, prohlížeč pro zbytek, ať je
 * výsledek stejný.
 */

/** [datum, orgán, bod, hlas, výsledek, [id tématu…], vazba na firmu 0/1] */
export type RadekHistorie = [
  datum: string,
  organ: string,
  bod: string,
  hlas: string,
  vysledek: string,
  tagy: string[],
  vazba: 0 | 1,
];

export function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** `temata`: id tématu na název. Téma bez názvu se vypíše podle id. */
export function radekHtml(r: RadekHistorie, sVazbou: boolean, temata: Record<string, string>): string {
  const [datum, organ, bod, hlas, vysledek, tagy, vazba] = r;
  const znacky = tagy.length
    ? `<span class="znacky">${tagy
        .map((id) => `<a class="znacka" href="/temata/${esc(id)}">${esc(temata[id] ?? id)}</a>`)
        .join('')}</span>`
    : '';
  const sloupecVazby = sVazbou
    ? `<td>${vazba ? '<span class="znacka znacka--vazba">vazba na dotčenou firmu</span>' : ''}</td>`
    : '';
  return (
    `<tr><td class="cislo">${esc(datum)}</td><td>${esc(organ)}</td><td>${esc(bod)}</td>` +
    `<td>${hlas}</td><td>${esc(vysledek)}</td><td>${znacky}</td>${sloupecVazby}</tr>`
  );
}
