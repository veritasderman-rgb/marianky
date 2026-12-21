# Validace hodnocení repozitáře a návrh oprav

Datum: 21. 12. 2026. Stav repa: commit `f5e7b8e` („Týdenní běh 2026-12-20“).
Ověřovaný dokument: externí hodnocení `hodnoceni-marianky.md` (4/5).

## Shrnutí

Hodnocení 4/5 obstojí. Jádro, tedy poctivá datová vrstva a slabší provoz, sedí. Lokálně jsem zopakoval `kontrola.py`, pyflakes i build webu a vyšly přesně podle hodnocení. Ve čtyřech věcech se ale hodnocení mýlí nebo něco nedotáhlo:

1. **Příčina pádů denního vydání je jiná.** Redakce za ně nemůže. V `main` není jediný commit „Redakce: schváleno“. Dne 17. 12. se během vydání ručně sloučil PR #84. Dne 20. 12. denní vydání počkalo na týdenní běh, ale `actions/checkout` pak stáhl SHA zafixované při spuštění (`1d7ddd7`), tedy `main` bez týdenního commitu. Škoda byla zatím malá: oba dny se ztratil jen log vydávání, protože žádná zpráva neměla vyjít.
2. **Týdenní e-mail neodešel hlavně kvůli chybějícím tajemstvím.** V logu všech běhů jsou prázdné `RESEND_API_KEY`, `BREVO_API_KEY`, `FB_PAGE_ID`. I v pondělí 7. 12., kdy se den trefil, log hlásí „Resend není nastaven“. Brevo navíc nemá `seznam_id` ani odesílatele. Posun cronu přes půlnoc je skutečný, ale je až druhá příčina. A i po doplnění klíčů vznikne kvůli `rezim: "koncept"` jen koncept.
3. **„Přijetí zpráv“ 16. 12. selhalo na tom, že PR byl draft** (`Pull Request is still a draft`, HTTP 405). Pak ho sloučil člověk.
4. **Čísla v hodnocení pocházejí ze zastaralé tabulky v README.** Hodnotitel je převzal, data jsou ale dál (viz níže). Skript `prehled_cisel.py` existuje, jen ho nic nespouští.

K tomu tři nová zjištění, která hodnocení nemá:

- **Concurrency skupina `tydenni-beh` ruší čekající běhy.** GitHub drží ve skupině jen jeden čekající běh. Nový čekající ruší starší (Přijetí zpráv, běh 47661158574, 6. 12. skončil `cancelled`). PR otevřený během týdenního běhu tak může zrušit čekající denní vydání.
- **Auto-merge mohl obejít redakci u existujících zpráv.** PR, který mění jen `data/zpravy/`, mohl přepnout zprávu čekající na redakci z `ceka` na `ok`, nebo přepsat schválený text, a sloučil by se sám. Nové zprávy ve stavu `ok` jsou v pořádku, tak je zakládá denní rutina se svou korekturou. Riziko bylo omezené tím, že auto-merge běží jen pro PR z vlastního repa. Opraveno v bodě 1.2.
- **`/api/odber-potvrdit` potvrzuje odběr požadavkem GET.** Poštovní skenery (Outlook Safe Links a podobné) odkaz otevřou a odběr potvrdí bez člověka. Dopad je malý, protože jde jen o adresu, která o odběr sama požádala.

## Jak spolu workflowy kolidují

```mermaid
flowchart LR
  subgraph skupina["concurrency: tydenni-beh (1 běží + 1 čeká)"]
    T["Týdenní běh<br/>neděle, 25 min až 2,5 h<br/>git push bez rebase"]
    D["Denní vydání<br/>cron 30 5 * * *, reálně 5 až 18 h později<br/>2× git push bez rebase"]
    P["Přijetí zpráv<br/>auto-merge PR"]
  end
  R["Ruční merge PR<br/>(mimo zámek)"]
  A["/api/redakce-schvalit<br/>zápis přes API se sha<br/>(mimo zámek)"]
  M[("main")]
  T --> M
  D -- "checkout starého SHA → push rejected (20. 12.)" --> M
  R -- "push rejected u denního (17. 12.)" --> M
  P --> M
  A --> M
  P -. "nový čekající ruší starší čekající" .-> D
```

## Validace bodů hodnocení

| # | Bod hodnocení | Verdikt | Co platí |
|---|---|---|---|
| 1 | Denní vydání padá na `git push` | **částečně** | Pády 17. 12. (běh 50046223216) a 20. 12. (50616562550) potvrzeny. Příčina: ruční merge PR #84 a checkout zastaralého SHA, ne redakce. |
| 2 | Riziko dvojího odeslání | **platí** | Stav kanálu se zapíše do souboru až po všech kanálech (`pipeline/vydavani.py:171–172`), runner je efemérní. Kanály nemají idempotenci ani kontrolu existujícího příspěvku. Duplicita by mohla vzniknout až 3× (`ZKOUSET_DNI=3`). Dnes jen teoreticky, protože klíče chybí. |
| 3 | Týdenní e-mail nikdy neodešel | **platí, jiná hlavní příčina** | `souhrny: []`, klíč `emaily` chybí. Hlavní příčina jsou chybějící secrets, druhá den v týdnu. Pondělí 14. 12. podle Prahy neproběhl žádný běh (slot se spustil v úterý 00:09). |
| 4 | `/api/odber` bez rate limitu | **platí** | `api/odber.js` nemá limit ani CAPTCHA, honeypot na `:24`. |
| 5 | `/api/redakce-schvalit` jen 800 ms zdržení | **platí, nízké riziko** | `:65`. Paralelní pokusy zdržení obejdou. Při dlouhém náhodném hesle je hádání nereálné. |
| 6 | Žádné jednotkové testy | **platí** | Žádné `test_*.py`, `tests/`, `conftest.py`. V CI není lint, pytest ani `astro check` (skript `check` ve `web/package.json` existuje, CI ho nevolá). |
| 7 | Auto-merge „Přijetí zpráv“ | **částečně** | Selhání 16. 12.: PR byl draft. Navíc šlo obejít redakci změnou existující zprávy (viz výše). |
| 8 | Dvě `vercel.json`, chybí bezpečnostní hlavičky | **platí** | Podle `docs/PROVOZ.md` se čte kořenová (Root Directory = kořen; jinak by se nenasadilo `api/`). Nastavení projektu ve Vercelu jsem neověřoval. |
| 9 | Pagefind bez stemmingu pro češtinu | **platí** | Pagefind 1.5.2 hlásí „doesn't support stemming for the language cs“. CLI nemá volbu pro stemming ani pro odstranění diakritiky. `--force-language` nepomůže. |
| 10 | Růst repa | **platí** | `data/` 296 MB, `web/dist` 261 MB. `.git` má 123 MB, ne 135 MB. |
| 11 | Nepoužitá proměnná | **platí** | `pipeline/dodatky.py:361`. Jediný nález pyflakes. |

Lokálně ověřené výsledky:

- `python3 kontrola.py --bez-dom`: 15 kontrol prošlo, 4 varování, exit 0. Varování se shodují s hodnocením slovo od slova.
- Build webu: projde, 3 345 HTML, 261 MB. Velikost tvoří hlavně `penize/` (80 MB, 1 778 stránek), `temata/` (49 MB), `lide/` (32 MB) a `pagefind/` (28 MB).
- `api/odber-potvrdit.js:35`: `if (doSeznamu.ok || zapnout.ok)`. Kontakt tak může zůstat odhlášený, i když se hlásí „potvrzeno“. Platí.
- Facebook: 36 zpráv `preskoceno` (záměrně, zpětné vydání, `pipeline/zpravy.py:720–729`) a 3 `nenastaveno` (chybí klíče). Nefunguje tedy žádný kanál kromě webu. Platí.
- Tři workflowy sdílejí `concurrency: tydenni-beh`. Platí.

### Čísla: README proti datům

Hodnocení čísla převzalo z README. Skutečný stav podle `python3 prehled_cisel.py`:

| Údaj | README a hodnocení | Data 21. 12. 2026 |
|---|---|---|
| jednání rady a zastupitelstva | 699 | 705 |
| bodů usnesení | 13 034 | 13 162 |
| hlasování / jmenovitých hlasů | 12 472 / 122 943 | 12 576 / 123 567 |
| smluv v registru | 6 871 | 6 999 |
| firem (ARES) | 4 194 | 4 197 |
| čísel zpravodaje / článků | 124 / 4 596 | 126 / 4 660 |
| mediálních článků | 718 | 728 |
| spojení usnesení → smlouva → peníze | 2 538 | 2 604 |
| týdenních vydání | 23 | 32 |
| záznamů zastupitelstva (přepisy) | 93 / 312 h | 97 / 320,6 h (`data/zaznamy/index.json`) |

### Drobné nepřesnosti v odkazech na řádky

- `kontrola.py` má 790 řádků, ne asi 760. `STARI_DNI` je na řádcích 45–49 a kontrola komisí na 353–418.
- `pipeline/zpravy.py:596–602` je jen docstring. Kontrola krátkých verzí je na řádcích 771–775.
- Ostatních 25 odkazů na řádky a 26 počtů řádků souborů sedí přesně.

## Návrh oprav

### Fáze 1: hned (malé zásahy, odstraní skutečné výpadky)

**Stav: hotovo** (body 1.1 až 1.5 jsou v tomto PR, bod 1.6 musí udělat správce repa).

**1.1 Push s rebase a checkout aktuálního `main`.** Nový skript `.github/pushnout.sh` před každým pokusem o push udělá `git pull --rebase --autostash` a zkusí to nejvýš pětkrát. Volají ho oba pushe v `denni-vydani.yml` i push v `tydenni-beh.yml` místo holého `git push`. Checkout v obou workflowech má `ref: ${{ github.ref }}`, takže stáhne vrchol větve při startu jobu, ne commit, na kterém běh vznikl. Skript jsem ověřil na dvou lokálních klonech: holý push byl odmítnut, skript udělal rebase, zachoval neuložené změny a pushnul. Při skutečném konfliktu v datech po pěti pokusech skončí chybou, stejně jako dnes, jen s jasnou hláškou.

**1.2 Přijetí zpráv** (`zpravy-prijeti.yml`):

- Rozpracovaný (draft) PR se přeskočí. Workflow se spustí znovu, až PR přejde do stavu „ready for review“.
- Vlastní concurrency skupina pro každý PR místo sdílené `tydenni-beh`. PR tak už nemůže zrušit čekající denní vydání. Denní a týdenní běh zůstaly ve společné skupině.
- Nový krok „Jen nové zprávy?“: automaticky se sloučí jen PR, který do `data/zpravy/clanky/` zprávy přidává. Když existující zprávu mění nebo maže, job nespadne, jen PR nechá člověku.

Oprava proti původnímu návrhu: nová zpráva s `"korektura": "ok"` není obejití redakce. Denní rutina si korekturu dělá sama (`docs/ZPRAVY.md`, `pipeline/zpravy.py:790–791`) a stav `ceka` mají jen ručně psané zprávy, které má někdo přečíst. Riziko tedy bylo jen u změny existující zprávy: přepnutí z `ceka` na `ok`, nebo přepis schváleného textu. To nový krok zachytí. Na historii to sedí: PR #65 a #81 (nové zprávy) by se sloučily samy, PR #80 (přepis čtyř existujících zpráv) by šel na člověka.

**1.3 Potvrzení odběru** (`api/odber-potvrdit.js`): „potvrzeno“ se vrátí, jen když prošlo přidání do segmentu i zapnutí odběru (`&&` místo `||`). Před nasazením stojí za to zkusit na testovací adrese, co Resend vrací při přidání kontaktu, který už v segmentu je. Kdyby vracel chybu, potvrzení u takového kontaktu skončí hláškou „chyba“ a bude potřeba 409 brát jako úspěch.

**1.4 Tolerance dne v týdnu** (`pipeline/vydavani.py`, nová funkce `_tyden_rozesilky`): týdenní souhrn smí odejít v určený den, nebo den po něm. Týden rozesílky se počítá z určeného dne, ne z dneška, takže úterní běh po pondělním nezaloží rozesílku podruhé. Ověřeno: 14. 12. i 15. 12. v 00:09 → týden 2026-T51, 16. 12. → nic.

**1.5 Nepoužitá proměnná** (`pipeline/dodatky.py`): `args` jsem nesmazal naslepo. Přepínač `--overit` totiž nedělá nic, protože ověření proti vzorku běží při každém běhu, jakmile `config/vzorek_dodatky.json` existuje (zatím neexistuje). Nápověda to teď říká. pyflakes je čistý.

**1.6 Nastavení mimo kód** (musí udělat správce repa, kód to nevyřeší):

- GitHub Secrets: `RESEND_API_KEY`, případně `BREVO_API_KEY`, a `FB_PAGE_ID` s `FB_PAGE_TOKEN`.
- `config/zpravy.json`: Brevo `seznam_id` a e-mail odesílatele. Jinak Brevo vypnout (`zapnuto: false`), ať nematou logy.
- Rozhodnout, kdy přepnout `rezim` z `koncept` na `odeslat`.

### Fáze 2: do měsíce (spolehlivost a hlídání)

**2.1 Idempotence kanálů** (bod 2 hodnocení). Po každém úspěšném odeslání hned uložit `vydano.json`, ne až na konci. Před příspěvkem na FB se podívat, jestli na stránce už není příspěvek se stejným odkazem. U Breva a Resendu před založením hledat kampaň nebo broadcast se stejným názvem týdne. Když selže push, nahrát `vydano.json` jako artefakt běhu, aby stav nezmizel.

**2.2 Kontrola týdenního e-mailu v `kontrola.py`.** Nová kontrola `kontrola_emailu` ve stylu ostatních (`v.varuj` / `v.projde`, zápis do `KONTROLY`). Když je kanál zapnutý, první zpráva vyšla před víc než týdnem a ve `vydano.json` chybí `emaily`, vrátí varování. Varování dá i tehdy, když je poslední e-mail starší než 9 dní. Dnes by varovala.

**2.3 Testy a CI.** Přidat `pytest` do `requirements.txt` a `tests/` s prvními testy:

- `lib/zpravy_kontrola.py`: `cisla_v_textu("7 200 000 Kč a 3,5 %") == [7200000.0, 3.5]`; zaokrouhlené „7,2 mil.“ je povolené; cizí číslo vrátí výhradu „nejsou v podkladu“; krátký text vrátí výhradu rozsahu.
- `lib/oprava_textu.py`: `oprav_znaky("ýR") == "ČR"`, `rozlep("MěstoUzavřelo") == "Město Uzavřelo"`, nezměněný běžný text. Doplnit vzorky ze zpravodaje pro každý typ poruchy.
- `pipeline/vydavani.py` (monkeypatch `nacti`, `uloz`, `nacti_clanky`, `datetime`): `uvolnit` pustí jen `korektura == "ok"` se `zverejnit <= dnes`; `_resend` nic nepošle mimo povolený den, při existujícím záznamu týdne a bez klíče.

Všechny tři moduly se naimportují bez sítě a bez klíčů (ověřeno). Do CI přidat workflow pro PR a push: `pyflakes`, `pytest`, `npm run check`.

**2.4 Bezpečnostní hlavičky a jedna konfigurace Vercelu.** Sloučit `vercel.json` a `web/vercel.json` (nebo `web/vercel.json` smazat) a doplnit:

```json
{ "key": "X-Frame-Options", "value": "DENY" },
{ "key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=()" },
{ "key": "Content-Security-Policy-Report-Only", "value": "default-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; img-src 'self' data: https:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'" }
```

CSP zatím jen Report-Only, protože stránky mají inline skripty.

**2.5 Omezení zneužití `/api/odber` a `/api/redakce-schvalit`.** V pořadí podle nákladů:

1. Pravidlo rate limit ve Vercel Firewall pro obě cesty, například 5 požadavků za minutu na IP. Bez kódu. Dostupnost na tarifu je potřeba ověřit.
2. Cloudflare Turnstile ve formuláři odběru. Zdarma, asi 25 řádků.
3. `Idempotency-Key` u Resendu po šestihodinových oknech na adresu. Ochrání jednu adresu před zahlcením, hromadný spam nezastaví.

K tomu kontrolovat minimální délku `ODBER_TAJEMSTVI` (32) a `REDAKCE_HESLO` (20) a token `REDAKCE_GITHUB` mít jako fine-grained PAT jen pro toto repo.

**2.6 Potvrzení odběru POSTem.** GET jen zobrazí stránku s tlačítkem, stav se mění až POSTem. Odstraní potvrzování poštovními skenery.

### Fáze 3: průběžně

- **README:** v týdenním běhu spouštět `prehled_cisel.py` a tabulku v README přepsat automaticky. Skript na to je, jen ho nic nevolá.
- **Vyhledávání:** stemming pro češtinu Pagefind nemá a přidat ho nejde. Lze přidat bez-diakritický a lowercase tvar názvů do `data-pagefind-meta`, případně zvýšit váhu názvů přes `data-pagefind-weight`. Funkční test vyhledávání zatím neproběhl.
- **Velikost repa:** surová data a cache sběračů přesunout do Releases nebo externího úložiště. Do gitu jen agregáty pro web.
- **Přepisy zastupitelstva:** Whisper lokálně (faster-whisper) mimo CI, po dávkách od nejnovějších jednání. Rozsah je 97 záznamů a 320 h.
- **Pinování akcí** `actions/*` na SHA.

## Co jsem neověřoval

- Nastavení projektu ve Vercelu (Root Directory, Firewall, tarif).
- Jestli jsou tajemství nastavená ve Vercelu pro funkce v `api/` (`RESEND_API_KEY` pro odběr). Prázdné jsou jen v GitHub Actions.
- Chování Resendu při duplicitním kontaktu a u `Idempotency-Key`.
- Funkční vyhledávání na webu, přístupnost grafů, Lighthouse.
- Právní závěry auditu DEVELOP CENTRUM.
