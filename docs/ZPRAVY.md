# Zprávy z dat

Krátké zprávy, které z nasbíraných dat píše jazykový model a které vycházejí po jedné denně — na webu, na Facebooku a v týdenním e-mailu podle témat. Web tak má nový obsah každý den, i když se sbírá jen jednou týdně.

Tohle je „fáze 2" ze [`ZADANI.md`](../ZADANI.md): **scraping dělá kód, porozumění dělá Claude.**

---

## Jak to běží

```
neděle  týdenní běh ──► pipeline.zpravy ──► data/zpravy/clanky/*.json   (fronta, každá zpráva má svůj den)
každý den  denní vydání ──► pipeline.vydavani --uvolnit ──► data/zpravy/vydano.json ──► commit ──► web se přestaví
                        └─► pipeline.vydavani --kanaly  ──► Facebook, v pondělí souhrn přes Brevo
```

Web ukazuje **jen** zprávy zapsané ve `vydano.json`. Soubor zprávy ve frontě sám o sobě nic nezveřejní.

### Kdo co dělá

| Krok | Kdo | Co |
|---|---|---|
| Náměty | kód | Nová smlouva nad 100 tisíc Kč, bod usnesení nad 500 tisíc Kč, článek zpravodaje ze zpravodajské rubriky. Vynechává smlouvy bez ceny, protistrany bez IČO, nájmy s neprůkazným směrem peněz a záznamy, kde je na obou stranách totéž IČO. |
| Třídění | Haiku | Ohodnotí zajímavost 1–5. Rutina (energie, pojištění, licence, bankovní účty) pod trojku se nepíše. |
| Psaní | Sonnet | Z balíčku faktů napíše titulek, perex a 2–4 odstavce. |
| Strojová kontrola | kód | Každé číslo v textu musí být v podkladu nebo být jeho zaokrouhlením. Co je v uvozovkách, musí být v podkladu doslova. Text nesmí převzít souvislý kus článku zpravodaje. |
| Korektura | Opus | Nezávislé čtení smyslu: kdo komu platí, co se schválilo a co se jen plánuje, není v textu nic navíc. |
| Krátké verze | Haiku | Příspěvek na Facebook, věta do newsletteru, 1–3 témata z číselníku. |
| Korektura krátkých verzí | kód + Opus | Stejná kontrola čísel a druhé čtení smyslu: zkrácením se nesmí obrátit, kdo komu platí, ani se z plánu stát hotová věc. Když neprojdou, jde ven perex a titulek zprávy. |

Když text neprojde, vrátí se pisateli s výhradami (nejvýš dvakrát). Když neprojde ani pak, **nevyjde** a uloží se s důvodem do `data/zpravy/zamitnute/`.

Modely, prahy a tempo se mění v [`config/zpravy.json`](../config/zpravy.json).

### Co hlídá útratu

- Fronta má strop 14 dní dopředu. Když je plná, nic se nepíše.
- Nejvýš 8 nových zpráv za běh.
- Námět se zpracuje jednou; `data/zpravy/index.json` (`pouzite`) drží, co už bylo použito, zamítnuto nebo vyhodnoceno jako nezajímavé.
- Spotřebu tokenů po činnostech zapisuje log `data/logy/<den>/zpravy.json`.

### Denní rutina bez klíče

Vedle týdenního běhu existuje naplánovaná úloha v Claude ([`RUTINA.md`](RUTINA.md)). Každý den zkontroluje frontu a chybějící zprávy napíše sama — `ANTHROPIC_API_KEY` k tomu nepotřebuje. Kód jí text ověří stejně (`pipeline.zpravy --prijmout`), korekturu smyslu dělá ona. Výsledek pošle jako pull request, který mění jen `data/zpravy/`. Takový pull request slučuje workflow `zpravy-prijeti.yml` sám, pokud projde kontrola dat; cokoliv, co sahá jinam, nechává člověku.

### Redakce: zprávy, které čekají na schválení

Zpráva s `kontrola.korektura: "ceka"` je ve frontě, ale ven nejde: `pipeline.vydavani --uvolnit` ji přeskočí, i když už její den přišel, a `kontrola.py` ji hlásí jen jako upozornění. Takhle se zakládají ručně psané zprávy (např. ze záznamu zastupitelstva), které má před vydáním někdo přečíst.

Čekající zprávy jsou vidět na stránce `/redakce`. Nevede na ni žádný odkaz, není v sitemapě ani ve vyhledávání a vyhledávačům se zakazuje (`noindex`). **Tajná není**: kdo zná adresu, texty si přečte. Vydat je ale bez hesla nejde.

Zaškrtnutí „Schváleno“ a heslo pošle stránka funkci `api/redakce-schvalit.js`. Ta v souboru zprávy přepne korekturu na `ok` (commit do `main`) a pustí workflow Denní vydání, takže zpráva naplánovaná na dnešek nebo dřív vyjde do pár minut včetně Facebooku. Zpráva s pozdějším datem vyjde ve svůj den.

V nastavení projektu na Vercelu musí být:

| Proměnná | Hodnota |
|---|---|
| `REDAKCE_HESLO` | dlouhé náhodné heslo, např. `openssl rand -base64 24` |
| `REDAKCE_GITHUB` | token GitHubu (fine-grained) jen pro tento repozitář: Contents a Actions, obojí read and write |

Bez nich stránka odpoví, že schvalování zatím není zapnuté. Schválit jde i ručně: přepsat v souboru `"ceka"` na `"ok"` a commitnout.

### Zpětný běh

První naplnění webu nebo díra po výpadku se dá dopsat zpětně: `--podklady N --k-datu 2026-09-15` vypíše náměty tak, jak vypadaly ten den, a `--prijmout SOUBOR --k-datu 2026-09-15` zprávu zařadí na nejbližší volný den od tohoto data. Je-li ten den už za námi, zapíše se zpráva rovnou mezi vydané se svým datem a na Facebook se neposílá. Strop fronty se na zpětný běh nevztahuje. Přepínač `--overit` zprávu jen zkontroluje a nic neuloží.

### Hluché týdny

Když je čerstvých námětů míň než pět, frontu doplní **archiv**: starší smlouvy nad milion s doloženým usnesením (řetěz s vysokou jistotou). Zpráva to v perexu přizná rokem smlouvy.

---

## Co je potřeba nastavit

Všechno jsou *secrets* repozitáře na GitHubu (Settings → Secrets and variables → Actions). Do konfigurace ani do kódu nepatří.

| Secret | K čemu | Bez něj |
|---|---|---|
| `ANTHROPIC_API_KEY` | psaní zpráv | krok se přeskočí, fronta se nedoplňuje |
| `FB_PAGE_ID`, `FB_PAGE_TOKEN` | příspěvky na stránku | kanál se zapisuje jako „nenastaveno" |
| `RESEND_API_KEY` | týdenní e-mail odběratelům | e-mail se neposílá |
| `BREVO_API_KEY` | týdenní souhrn | souhrn se neposílá |

### Facebook

Potřebný je **token stránky** (ne osobní) s oprávněním `pages_manage_posts`, nejlépe dlouhodobý. Příspěvek tvoří krátký text a odkaz na zprávu; náhled si Facebook bere z Open Graph značek stránky.

Příspěvek odchází až ve chvíli, kdy nasazený web zprávu opravdu vrací. Kdyby odešel dřív, Facebook by si jako náhled uložil stránku 404.

### Resend — odběr novinek e-mailem

Odběr má dvě půlky a každá potřebuje klíč jinde.

**Přihlášení (Vercel).** Formulář na `/odber` volá funkci `api/odber.js`. Ta nikoho nepřihlásí, jen pošle e-mail s podepsaným odkazem (platí 72 hodin). Teprve kliknutí na odkaz (`api/odber-potvrdit.js`) zapíše adresu do segmentu v Resendu. Odhlášení řeší Resend odkazem v každém e-mailu. V nastavení projektu na Vercelu musí být:

| Proměnná | Hodnota |
|---|---|
| `RESEND_API_KEY` | klíč k Resendu (plný přístup: posílá e-maily a zapisuje kontakty) |
| `ODBER_TAJEMSTVI` | dlouhý náhodný řetězec, např. `openssl rand -hex 32` |
| `RESEND_SEGMENT_ID` | `resend.segment_id` z `config/zpravy.json` |
| `ODBER_ODESILATEL` | nepovinné; výchozí `Naše Mariánky <josef@josefpavlovic.cz>` |

Bez nich formulář odpoví, že odběr zatím není zapnutý.

**Rozesílka (GitHub Actions).** `pipeline.vydavani --kanaly` v pondělí založí v Resendu rozesílku se zprávami týdne a odkazem na týdenní přehled. Potřebuje secret `RESEND_API_KEY` v repozitáři. `resend.rezim` je zpočátku `koncept`: rozesílka se jen založí a čeká v Resendu na ruční odeslání. Až bude první vypadat dobře, přepnout na `odeslat`.

Doména odesílatele musí být v Resendu ověřená včetně DKIM a SPF, jinak e-maily končí ve spamu.

### Brevo — odběr podle témat

Jeden seznam odběratelů, u kontaktu zaškrtávací atributy `TEMA_<TÉMA>` (např. `TEMA_DOPRAVA`) a `TEMA_VSE`. Souhrn je jedna kampaň pro celý seznam; každá zpráva je v ní obalená podmínkou nad atributy, takže odběratel vidí jen svá témata a dostane jeden e-mail, ne tři.

Postup napojení:

1. Do secrets přidat `BREVO_API_KEY`.
2. V Brevu založit seznam a ověřit odesílatele; ID seznamu a e-mail odesílatele vyplnit v `config/zpravy.json` (`brevo.seznam_id`, `brevo.odesilatel.email`).
3. Jednorázově založit atributy témat: `BREVO_API_KEY=… python3 -m pipeline.vydavani --brevo-atributy`
4. Přihlašovací formulář udělat v Brevu se zaškrtávacími poli pro tytéž atributy a vložit ho na web.

`brevo.rezim` je zpočátku `koncept`: kampaň se v Brevu založí a čeká na ruční odeslání. Až bude první souhrn vypadat dobře, přepnout na `odeslat`.

Vedle e-mailu slouží odběru RSS: `/zpravy/rss.xml` a pro každé téma `/zpravy/tema/<téma>/rss.xml`.

---

## Ruční práce

```bash
python3 -m pipeline.zpravy --nasucho     # jaké náměty by se teď psaly; model se nevolá
python3 -m pipeline.zpravy               # napsat a zařadit (potřebuje ANTHROPIC_API_KEY)
python3 -m pipeline.vydavani --uvolnit   # pustit ven, co má dnes vyjít
python3 kontrola.py --bez-dom            # znovu ověří čísla všech zpráv proti podkladům
```

- **Stáhnout vydanou zprávu:** smazat její záznam z `data/zpravy/vydano.json` a commitnout. Soubor zprávy smazat taky, jinak vyjde znovu.
- **Posunout nebo zrušit zprávu ve frontě:** změnit `zverejnit` v jejím souboru, nebo soubor smazat. Klíč v `index.json` (`pouzite`) nechat, aby se nenapsala znovu.
- **Opravit text ručně:** jde to, ale `kontrola.py` ho ověří proti uloženému podkladu stejně jako text od modelu.

---

## Co je v datech

`data/zpravy/clanky/<id>.json` — zpráva: `titulek`, `perex`, `odstavce`, `fakta` a `zdroje` (sestavené z dat, ne modelem), `temata`, `zverejnit`, `kratce` (Facebook, newsletter), `kontrola`, `modely` a celý `podklad`, ze kterého vznikla.

`data/zpravy/vydano.json` — co už vyšlo, kdy, a jak dopadl který kanál; `souhrny` drží odeslané týdenní e-maily.

`data/zpravy/index.json` — fronta a použité náměty.

---

## Co to neumí

- **Číslo napsané slovem** („tři roky") strojová kontrola nevidí. Pisatel má proto pokyn psát čísla číslicemi a smysl hlídá korektura.
- **Směr peněz** registr u části smluv plete (viz `scrapers/hlidac_api.py`). Kde není spolehlivý, zpráva neříká, kdo komu platí.
- **Spojení usnesení se smlouvou** je odhad. Při střední jistotě to zpráva výslovně píše; nízká jistota se do zpráv nedostane vůbec.
- **Úřední deska** náměty nedává — má jen názvy dokumentů, ne obsah.
- **Fotky** zprávy nemají. Zpravodaj je autorské dílo města; přebírají se fakta, ne snímky ani formulace.
