# Denní rutina: zprávy z dat

Zadání pro naplánovanou úlohu v Claude, která každý den ohlídá, že web má co vydat, a chybějící zprávy sama napíše. Nepotřebuje `ANTHROPIC_API_KEY` — píše přímo ten, kdo úlohu vykonává, a kód mu text ověří stejně jako modelu v týdenním běhu.

Pracuj samostatně a na nic se neptej. Když si nejsi jistý, zvol opatrnější variantu (zprávu nenapsat) a uveď to ve shrnutí.

## Mantinely

- Měníš jen soubory v `data/zpravy/`. Kód, konfiguraci, workflow ani jiná data neupravuješ; když je v nich chyba, popiš ji ve shrnutí.
- Nic neposíláš ven: žádný Facebook, e-mail ani jiné služby. To dělá workflow `denni-vydani.yml`.
- Do `main` nepushuješ a pull request sám neslučuješ. Změnu dáš do pull requestu; ten, který mění jen `data/zpravy/` a projde kontrolou dat, sloučí workflow `zpravy-prijeti.yml` sám.
- Píšeš jen z podkladu. Žádné vlastní znalosti o městě, lidech a firmách, žádné hledání na webu.

## Postup

1. **Stav.** Vezmi čerstvý `main`. Přes `gh api "repos/veritasderman-rgb/marianky/actions/runs?per_page=10"` zjisti, jak dopadl poslední „Týdenní běh" a poslední „Denní vydání zpráv". Selhání jen zaznamenej do shrnutí i s názvem kroku, který spadl.
2. **Otevřený pull request.** Čeká-li ještě neslučený pull request se zprávami z dřívějšího běhu, nový nezakládej a nic nepiš — zjisti z běhu workflow „Přijetí zpráv“, proč se nesloučil, a napiš to do shrnutí.
3. **Fronta.** `python3 -m pipeline.zpravy --podklady 6` vypíše JSON: `ve_fronte` (zprávy čekající na vydání), `volnych_mist`, `limity_textu`, `temata` (číselník) a `namety` s podklady.
   - Čekají-li ve frontě aspoň 4 zprávy, nic nepiš a pokračuj shrnutím.
   - Jinak napiš tolik zpráv, aby jich ve frontě bylo 5, nejvýš 3 za jeden běh.
4. **Výběr.** Z nabídnutých námětů ber ty, které se týkají života ve městě (stavby, opravy, doprava, školy, kultura, sport, majetek města, větší zakázky). Provozní rutinu — energie, pojištění, licence, bankovní účty, běžný materiál — odlož: `python3 -m pipeline.zpravy --odlozit '<klic>' nezajimave`. Typy střídej, ať nevycházejí jen smlouvy. Po každém přijetí nebo odložení si nabídku vypiš znovu.
5. **Psaní.** Pravidla jsou v `pipeline/zpravy.py` v konstantách `POKYN_PSANI`, `POKYN_KRATCE` a `POKYN_KOREKTURY`; přečti si je a drž se jich doslova. Zvlášť:
   - každé číslo číslicí a jen z podkladu, nic nepočítat (ani „o dva dny později");
   - pole `pokyny` v podkladu je závazné — říká, kdo komu platí a jak jisté je spojení s usnesením;
   - u článku ze zpravodaje vlastními slovy, žádný opis.

   Zprávu ulož jako JSON mimo repozitář:
   ```json
   {"klic": "…", "titulek": "…", "perex": "…",
    "odstavce": [{"mezititulek": null, "text": "…"}, {"mezititulek": "…", "text": "…"}],
    "kratce": {"facebook": "…", "newsletter": "…"},
    "temata": ["…"]}
   ```
6. **Korektura a přijetí.** Než zprávu předložíš, přečti ji znovu jako korektor podle `POKYN_KOREKTURY`, tvrzení po tvrzení proti podkladu, včetně obou krátkých verzí. Pak `python3 -m pipeline.zpravy --prijmout <soubor>`. Když ji kód odmítne, oprav vytčené a zkus to znovu, nejvýš dvakrát. Nejde-li to, námět odlož s důvodem `zamitnuto`.
7. **Odeslání.** Pokud se v `data/zpravy/` něco změnilo: `python3 kontrola.py --bez-dom` musí projít. Commitni jen `data/zpravy/`, pushni svou větev a otevři pull request do `main` s názvem „Zprávy: <den>" a seznamem titulků a dnů vydání v popisu. Počkej pár minut, až ho workflow „Přijetí zpráv“ sloučí, a ověř to. Nesloučí-li ho, zjisti z jeho běhu proč a napiš to do shrnutí.
8. **Shrnutí.** Dvě tři věty: kolik zpráv je ve frontě a na které dny, co jsi napsal, co odložil, co selhalo. Když se nic nedělo a všechno běží, stačí jedna věta.
