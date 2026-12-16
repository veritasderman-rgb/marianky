// @ts-check
import fs from 'node:fs';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import nazvyPoBuildu from './nazvy-po-buildu.mjs';

/* Veřejná adresa webu je na JEDNOM místě: config/zpravy.json, pole `web`.
   Čte ji i pipeline (odkazy v e-mailech a RSS). Tady z ní vzniká `site`:
   potřebuje ho sitemap, kanonické adresy a náhledy při sdílení. */
const SITE = JSON.parse(fs.readFileSync(new URL('../config/zpravy.json', import.meta.url), 'utf-8')).web;

/* Datum buildu jako `lastmod` v sitemapě. Statický web se celý přestaví
   po každém běhu sběru, takže každá stránka je k tomuto dni čerstvá.
   Přesnější datum po stránkách nemáme. */
const LASTMOD = new Date();

// Statický výstup pro Vercel. Žádný adaptér — build produkuje čisté HTML do dist/,
// které Vercel servíruje jako statické soubory.
export default defineConfig({
  site: SITE,
  integrations: [
    sitemap({
      lastmod: LASTMOD,
      /* Stránky s noindex do sitemapy nepatří. */
      filter: (stranka) => !/\/(404|redakce)\/?$/.test(stranka),
      /* Vercel servíruje adresy bez lomítka na konci (vercel.json:
         trailingSlash false). Sitemapa musí mít stejný tvar jako canonical. */
      serialize: (polozka) => {
        const u = new URL(polozka.url);
        if (u.pathname !== '/') u.pathname = u.pathname.replace(/\/+$/, '');
        return { ...polozka, url: u.href };
      },
    }),
    nazvyPoBuildu(),
  ],
  output: 'static',
  trailingSlash: 'ignore',
  build: {
    format: 'directory',
  },
  devToolbar: {
    enabled: false,
  },
  compressHTML: true,
});
