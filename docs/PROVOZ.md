# Provoz

Co spustit, v jakém pořadí a co dělat, když něco selže.

---

## Rychlý start

```bash
# jednorázově
pip install requests "selectolax<1"
sudo apt-get update && sudo apt-get install -y poppler-utils   # bez update selže na 404
cd web && npm install

# token Hlídače státu (zdarma po registraci na hlidacstatu.cz)
echo 'HLIDAC_TOKEN=...' > .env      # .env je mimo git, nikdy ho necommituj

# týdenní běh
python3 run_tyden.py
```

Vydání se generuje do `data/vydani/`, web se staví z `web/`.

---

## Co musí proběhnout z tvé sítě

Zbyl jeden zdroj: záznamy jednání na YouTube. Kontejner, ve kterém projekt vznikal, má na ně zablokovaný přístup — **není to chyba kódu**. Pozor ale na to, co z jiné sítě NEspraví: titulky u záznamů města vypnuté jsou, a to platí odkudkoliv (viz níž).

Úřední deska tady dřív stála jako druhá věc. **Není to pravda a sekce je smazaná** — příčina byla zaměněná adresa, ne blokace, a je opravená; běh 14. 9. 2026 stáhl 6 747 dokumentů do 11. 9. 2026 bez chyby. Co o tom zdroji platí dnes, je v [`datove-zdroje.md`](datove-zdroje.md) a v odstavci o tempu níž.

### Přepisy jednání zastupitelstva

YouTube na sdílené adrese kontejneru vracel `HTTP 429`. Výpis playlistu prošel (proto víme, že záznamů je 94), stažení titulků ne.

```bash
python3 scrapers/zaznamy.py     # seznam záznamů + spárování s usneseními
python3 -m pipeline.prepis      # titulky → prohledávatelné bloky s odkazem na vteřinu
```

#### Titulky NEJSOU — ověřeno, cesta vede jen přes Whisper

Tohle je zjištěné, ne odhadnuté, a **ruší dřívější předpoklad, že stačí stáhnout automatické titulky**.

Knihovnou `youtube-transcript` bylo otestováno osm záznamů zastupitelstva napříč roky 2024–2026. Výsledek: **0 z 8**, u všech `TranscriptDisabledError`. Kontrolní video s titulky přitom prošlo (61 segmentů), takže **nejde o blokaci prostředí** — město má u svých záznamů titulky prostě vypnuté.

Z toho plyne, že žádný nástroj na stahování přepisů nepomůže. Není co stahovat.

**Zbývá tedy jediná cesta: přepis ze zvuku (Whisper).** Rozsah je změřený z playlistu:

| | |
|---|---|
| záznamů | 93 (delších než 10 minut) |
| celkem zvuku | **312 hodin** |
| medián délky | 3,5 h |
| nejdelší | 7,3 h |

To je práce na dny strojového času, ne na odpoledne. Rozumný postup:

1. **Začni jedním záznamem**, ať víš, jaká je kvalita přepisu u sálového zvuku a jestli dává smysl pokračovat.
2. Použij `faster-whisper` s modelem `small` nebo `medium` a češtinou (`--language cs`); `large` je přesnější, ale na 312 hodin neúměrně pomalý.
3. **Na GPU to trvá hodiny, na CPU dny.** Dá se to rozložit — pipeline zpracuje každý záznam samostatně, takže se dá přidávat postupně.
4. Stahování zvuku (`yt-dlp`) musí běžet z tvé sítě, kontejner má IP blokovanou.

Priority podle užitku: nejnovější volební období napřed, starší záznamy až potom.

Skript rozliší „video nemá titulky" od „YouTube nás odmítl" — druhé je chyba prostředí, ne zdroje.

#### Co přesně blokuje a co s tím nepomůže

Ověřeno měřením, ne odhadem: požadavek na stránku videa se přesměruje na `google.com/sorry/index`, což je **antiabuzní blokace Googlu**, a se souhlasovou cookie přijde `HTTP 429` s hláškou o neobvyklém provozu.

Blokace tedy sedí na **odchozí IP adrese**, ne na použité metodě. Z toho plyne praktický důsledek:

- **Nástroj běžící ve stejném prostředí nepomůže** — ať jde o `yt-dlp`, knihovnu pro přepisy nebo jinou obálku, všechny nakonec sáhnou na tutéž adresu z téže IP a dostanou tentýž 429. Souhlasová cookie ani jiná hlavička na tom nic nemění.
- **Pomůže cokoliv, co běží jinde** — spuštění z vlastní sítě, nebo služba, která přepis stáhne na svých serverech a vrátí hotový text.

#### Tři cesty, jak přepis pořídit

Pipeline je schválně nenáročná na to, odkud text přijde. Stačí soubor v `data/zaznamy/titulky/` pojmenovaný podle identifikátoru videa:

| formát | přípona | odkud |
|---|---|---|
| titulky WebVTT | `.vtt` | `yt-dlp`, stažení z vlastní sítě |
| titulky SubRip | `.srt` | Whisper a většina přepisovacích nástrojů |
| **prostý přepis** | `.txt` | **tlačítko „Zobrazit přepis" přímo na YouTube — zkopírovat a vložit** |

Poslední řádek je záměrná pojistka: prostý přepis se střídavými řádky „čas / text" **nepotřebuje žádný nástroj, přihlášení ani průchodnou IP adresu**. Když všechno ostatní selže, přepis se dá pořídit ručně a pipeline ho zpracuje stejně — rozdělí na bloky, přiřadí řečníky a udělá odkazy na vteřinu záznamu.

```bash
# ať už přepis vznikl jakkoliv:
cp muj-prepis.txt data/zaznamy/titulky/ml3vq41WpEs.txt
python3 -m pipeline.prepis
```

---

## Web města má sdílený strop, ne blokaci

`www.muml.cz` odpovídá normálně — běh 14. 9. 2026 z něj stáhl celou úřední desku (6 747 dokumentů do 11. 9. 2026), archiv novinek (2 857 článků) i zbytek, bez jediné chyby. Když ho někdy najdeš „nedostupný", **nesahej po tom jako po vlastnosti zdroje**: strop je sdílený a nejspíš jsme si ho vyčerpali sami. V jedné fázi na web chodilo pět modulů naráz a stáhlo se z něj 1,7 GB; blokace pak trvala zhruba 90 minut a dopadla i na moduly, které s tím neměly nic společného.

`lib/core.fetch()` proto drží minimální odstup mezi požadavky na stejný server (1,5 s na `muml.cz`), sdílený přes soubor mezi procesy. **Kdo z muml.cz tahá hromadně, počítá s tím, že ten strop platí pro všechny běžící moduly naráz** — dvě vlákna tempo nezdvojnásobí.

Daň za to je čas: celý `scrapers.muml` trvá **hodinu a půl**, z toho 73 minut stahování detailů novinek a 21 minut detailů desky. Právě tohle vyčerpalo dvouhodinový limit v GitHub Actions u běhů 23. 8., 30. 8. a 6. 9. 2026.

```bash
python3 scrapers/muml.py        # jen web města
python3 -m pipeline.vydani      # přegenerovat vydání
```

---

## Týdenní běh

`run_tyden.py` spouští sběrače a pak navazující zpracování. Je inkrementální — bere jen to, co přibylo.

```bash
python3 run_tyden.py                 # celý běh
python3 run_tyden.py --bez-sberu     # jen přepočítat z už stažených dat
python3 run_tyden.py --jen usneseni hlasovani
```

Návratový kód **1** znamená, že selhal povinný zdroj. Log každého běhu je v `data/logy/{datum}/`.

### Zprávy z dat a denní vydání

Poslední krok týdenního běhu (`pipeline.zpravy`) píše z nových dat krátké zprávy a řadí je do fronty. Ven je po jedné denně pouští samostatný workflow `denni-vydani.yml`, který je také posílá na Facebook a do týdenního e-mailu. Bez `ANTHROPIC_API_KEY` se krok přeskočí a zbytek běhu tím netrpí. Všechno podstatné je v [`ZPRAVY.md`](ZPRAVY.md).

### Co se rozlišuje a proč na tom záleží

Každá sekce vydání nese stav:

| stav | význam |
|---|---|
| `ok` | data se načetla a v období se něco dělo |
| `prazdno` | data se načetla a v období opravdu nic nebylo |
| `chybi` | zdroj nebyl dostupný — **o období nevíme nic** |
| `zastarale` | zdroj odpověděl, ale končí dávno před obdobím |

Tohle je páteř celé důvěryhodnosti. Kdyby „nic se nedělo" splynulo s „nepodařilo se načíst", přehled by tiše lhal právě v tom týdnu, kdy by na tom nejvíc záleželo.

### Znaky sekcí

Poslední krok běhu je `pipeline.znaky_sekci`. Spočítá z hotových dat miniaturní grafiku, kterou má na webu každá sekce — sloupce ročních výdajů u peněz, hranici katastru u mapy, 21 teček u zastupitelstva. Vzniká `data/znaky/sekce.json`, web z něj při buildu skládá SVG.

Není povinný: bez něj se web sestaví a odkazy fungují, dlaždice rozcestníku jen nemají obrázek dat a na stránce je o tom napsaná hláška.

Znak je vždy graf ze skutečných dat, nikdy piktogram. Proto se dá i pokazit stejně jako graf, a `kontrola.py` na to má test: **znak nesmí kreslit ve všech bodech stejnou hodnotu.** Přesně to se stalo napoprvé — znak hlasování ukazoval „podíl schválených návrhů", jenže portál zveřejňuje jen schválená hlasování, takže podíl byl u všech 12 349 záznamů 100 %. Obrázek se tvářil, že něco měří, a přitom kreslil konstantu. Teď ukazuje počet hlasování za rok s barevnou špičkou nejednomyslných — a je z něj vidět, že jich ubývá: ze 131 z 471 v roce 2012 na 57 z 968 v roce 2025.

### Stav sběru dat na úvodní stránce

Tabulka „Stav sběru dat" na `/` se **neskládá ručně**. Dřív měla šest řádků z doby šesti sekcí a o zbylých šestnácti mlčela. Teď ji staví `web/src/lib/stav_sekci.ts` ze čtyř věcí, které už existují: rejstříku sekcí (`web/src/lib/sekce.ts`), znaků (`data/znaky/sekce.json` — odtud počet záznamů a cesta ke zdrojovému souboru), záznamu posledního běhu (`data/logy/<den>/beh.json`, nejnovější den, který ho má) a mapy zdrojů (`config/diagramy.json`).

U každé sekce se rozlišují **tři různé věci**: jestli data na disku jsou, k jakému dni jsou (`generovano` v souboru; u usnesení a hlasování datum posledního jednání), a jak dopadl krok běhu, který sekci plní. Selhaný krok nad staršími daty je běžný stav — web ukazuje minulý výsledek a tabulka to řekne. Mapa „krok → sekce" je v `stav_sekci.ts` (`KROKY_SEKCE`); **když přibude modul do `run_tyden.py`, přibude i tam**, jinak sekce hlásí „v posledním běhu neběžel žádný krok".

Krok se hodnotí ze tří míst: z `beh.json` (stav kroku a **režim běhu** — `rezim.bez_sberu`, `rezim.jen`), z logu modulu téhož dne (`uspech`, `chyby` — krok, který doběhl, ale hlásí chyby, je „s chybami", ne „v pořádku") a z toho, které očekávané kroky v běhu **vůbec nebyly**: cílený běh `--jen usneseni` nechá tagování neběžet a řádek to řekne („část kroků neběžela"), nezelená se. Log modulu se k běhu páruje podle času: `beh.json` nese `zacatek` a `konec`, log modulu svůj `zacatek`, a bere se jen log, který padne do okna běhu — ruční spuštění modulu o pár hodin později log téhož jména přepíše a nesmí měnit, jak běh dopadl. Záznamy před 9/2026 okno nemají, tam zbývá shoda podle dne. Jména logů, která se neshodují se jménem modulu (web města píše `muml-*`, snímky `muml-snapshoty`), jsou vyjmenovaná v `stav_sekci.ts` (`LOGY_MODULU`). `run_tyden.py` navíc od 9/2026 překládá nenulový návratový kód `main()` na `selhal` — monitor, srovnání a web města tak hlásí selhání, dřív stály v souhrnu jako `ok`.

Běh, který skončí `chybi_main`, tabulka ukáže jako „přeskočen: modul nemá vstupní bod". Přesně tak se od srpna 2026 tiše přeskakoval rozbor článků zpravodaje (`pipeline/clanky.py` měl jen `hlavni()`); nová čísla se na články nerozebírala. Modul má teď `main()`, inkrementální — rozebere jen to, co sběrač stáhl nově.

Deník změn „Co v přehledu přibylo" bere z `config/novinky.json`. Je to autorská znalost, ne údaj o městě — proto config. Když přibude sekce nebo napojení, přidej položku (datum, nadpis, věta, cesta), nejnovější nahoru.

### Docházka, členství a hosté z komisí

`pipeline.komise_prehled` kromě rozboru zápisů skládá ještě tři soubory:

- **`data/komise/ucast.json`** — kdo na jednání chodil. **Jmenovatel je počet jednání, na kterých zápis toho člověka uvádí, ne počet všech jednání komise.** Složení se v čase mění a rozcestník samosprávy uvádí jen to dnešní; jinak by členovi jmenovanému letos vyšly absence z let, kdy v komisi nebyl. „Nepřítomen“ a „omluven“ se nesčítají — důvod rozliší jen část zápisů.
- **`data/komise/clenstvi.json`** — totéž po osobách, spárované s rejstříkem osobností podle **množiny slov jména**, ne podle pořadí: Komise lázeňství píše „Richter Jiří“, ostatní „Jiří Richter“. Docházka se bere jen z té komise, o kterou jde — první verze ji kopírovala podle jména a přiřadila účast z Komise kultury i Finančnímu výboru, který zápisy vůbec nemá.
- **`data/komise/hoste.json`** — firmy, které přišly na komisi, dohledané v registru smluv. `shoda: ico` je doklad, `nazev` a `nazev-bez-formy` odhad. Město samo se mezi hosty nepočítá; úředník na komisi vlastního města není stopa.

**Hlavička zápisu je křehká.** „Nepřítomni:“ nebyla mezi rozpoznávanými nadpisy, takže seznam přítomných pokračoval přes ni dál a vznikala jména typu „Vladimír Kafka Nepřítomni: Patricie Irlveková“ — přítomný člen slepený s nepřítomným. Kontrola jména teď takové slepence pozná, zahodí a zápis z docházky vyřadí celý; **přisoudit někomu cizí absenci je horší než účast neuvádět**. Komise lázeňství navíc píše hlavičky verzálkami („PŘÍTOMNI:“) — bez case-insensitive vzoru vypadlo 83 z jejích 87 zápisů.

Pozor i na tituly: vzor `p` bez pravé hranice slova sežral první písmeno z „Petr“ a „Dr“ z „Drexler“.

### Nerozebrané zápisy NEJSOU skeny

Všechny stažené zápisy textovou vrstvu mají; nejchudší má 450 znaků. Chybí jim struktura — číslované body a blok „Usnesení“. Každý nerozebraný zápis proto nese `duvod`, protože „nepodařilo se to přečíst“ bez důvodu je jen omluva.

Rejstřík je širší než to, z čeho máme text. **Archivy ZIP se otevírají** — město v nich zveřejňuje zápis spolu s podklady jednání (66 z 469 položek rejstříku, 200 souborů uvnitř). Zápis se z archivu vytáhne, přílohy zůstávají jen vypsané: jsou to rozpočty, žádosti o dotace a prezenční listiny, tedy podklady, ne zápis.

Tři věci, na kterých to stojí:

- **Přípona na disku nic neříká.** Sběrač ukládá všechno stažené pod klíčem z URL s koncovkou `.pdf`, takže se rozhoduje podle prvních dvou bajtů (`PK`).
- **Jména v ZIPu bez příznaku UTF-8 leží v CP852**, ne v CP437, jak je dekóduje Python. Bez převodu by v datech stálo „Zápis z jednání ƒ.24_KLCR“ místo „č.24“.
- **Jména se sjednocují do NFC.** Archivy zabalené na macOS je nesou v NFD — „Zápis“ je tam `Z` + `a` + kombinující čárka — a vzor `z[áa]pis` se do toho netrefí. Kvůli tomu vypadl soubor „Zápis_23.KS_20.07.2017.pdf“ ze třídy zápisů.
- **Který soubor je zápis, rozhoduje jméno, ne velikost.** Příloha bývá naskenovaná a tím pádem několikanásobně větší; první verze proto z „zápisových“ souborů brala ten největší a vybrala „Zapis_07.KS — příloha č. 1“ místo zápisu. Soubor s „příloha“, „prezenční listina“, „žádost“ nebo „rozpočet“ v názvu se za zápis nevydá nikdy — **raději archiv vynechat než uložit žádost o dotaci jako jednání komise**.
- **Náhradník se hledá jen ve třídě prvního kandidáta.** Když je zápis sken, zkusí se další zápis — nikdy soubor z jiné třídy. Bez toho propadl výběr u jednání KLCR z 26. 5. 2020 na prezentaci „Sasková Andrea_lazne jako dovolena.pdf“, která se uložila jako text jednání, zatímco skutečný (naskenovaný) zápis skončil mezi přílohami.

Soubory `.docx` čte `lib.core.docx_na_text` (docx je ZIP s XML); starý binární `.doc` přečíst nejde a nepředstírá se to. Rejstřík navíc jeden `.docx` vede jako `.zip` — pozná se podle `word/document.xml` uvnitř.

Co zbývá, jsou **skeny**: PDF, ze kterých `pdftotext` nevrátí nic, ať leží v rejstříku samostatně nebo uvnitř archivu. Tam by OCR pomohlo.

### Návaznost komise → rada

`pipeline.retez_komise` skládá `data/retez/komise_rada.json`: co komise navrhly radě a co s tím rada udělala. Jsou to **dvě různě jisté věci a nesmí se slít**:

- **Doložené projednání.** Usnesení rady samo říká „bere na vědomí zápis z jednání Komise kultury ze dne 13. 03. 2023". Ten zápis v datech máme a datum sedí — je to citace, ne odhad. Slabší varianta je zápis, který stojí jen na programu jednání; usnesení o něm zdroj nezveřejnil, a je to u něj napsané.
- **Odhad podle tématu.** Mezi zápisem komise a usnesením rady **neexistuje společné číslo**. Spojení drží jen shoda neobvyklých slov, případně částka a čas — a nese `jistota` jako řetěz na smlouvy.

Modul netvrdí kauzalitu: že zápis ležel radě na stole, neznamená, že se jím řídila. A `bez_odezvy` **není seznam přehlížených návrhů** — rozhodnutí může být zapsané jinými slovy, může patřit stavebnímu úřadu místo radě, nebo ho párování nenašlo.

Práh je schválně tvrdý: dvě sdílená slova, která jsou v usneseních vzácná, nebo jedno velmi vzácné se sedící částkou. Napoprvé stačila dvě mírně neobvyklá slova a doporučení o parkovacích stáních se spojilo s investicí do golfového areálu přes „vybudovat" a „režim".

Kontrolu má `kontrola.py` (`řetěz komise → rada`): hlídá, že se doložené a odhadnuté nezaměnily v poli ani v jistotě a že žádné spojení nemíří zpátky v čase.

**Přesnost odhadu je změřená, ne odhadnutá.** `config/vzorek_retez_komise.json` drží lidský verdikt nad reprodukovatelným vzorkem — všechna spojení s vysokou a střední jistotou a každé čtvrté s nízkou. Dnes: vysoká 3/3, střední 10/13, nízká 10/19, celkem 23 z 35. **U nízké jistoty je tedy zhruba každé druhé spojení vedle** a web to říká čtenáři rovnou. Vzorek zastarává: když se párování změní, posouzené dvojice zmizí a měření přestane platit — `kontrola.py` hlásí, když jich chybí přes pětinu.

### Rozpočet DOM uzlů

Poslední kontrola běží nad **sestaveným webem**, ne nad daty: spočítá otevírací tagy v každém `web/dist/**/*.html` a spadne, když stránka přeroste 45 000 uzlů; nad 25 000 varuje. Čísla nejsou vycucaná — `/hlasovani` mělo 250 289 uzlů a nenačetlo se. Komprese ten problém schová (3 MB HTML jde po drátě jako 200 kB), takže **velikost přenosu není měřítko**. Kontrola se přeskočí s varováním, když `web/dist` neexistuje; pusť ji tedy až po `npm run build`.

### Schémata

Po znacích sekcí běží `pipeline.diagramy`. Spočítá devět schémat do `data/diagramy/*.json`; web z nich při buildu skládá SVG na `/diagramy` a na stránky sekcí.

Sedm schémat je celé z dat města. Dvě — mapa „který zdroj plní kterou sekci" a datový model projektu — stojí na `config/diagramy.json`, protože to je znalost o projektu, ne údaj o městě. **Když se přidá zdroj nebo se změní struktura dat, musí se ten soubor upravit ručně;** sběr to nepozná.

Schéma týdenního běhu si seznam kroků čte přímo z `run_tyden.py`, takže se nemůže rozejít s tím, co se v neděli spustí. Nový modul se v diagramu objeví sám.

Modul není povinný. Bez něj se web sestaví a stránka `/diagramy` napíše, že se schémata nepodařilo spočítat.

Zastaralost se poměřuje **tolerancí podle toho, jak často se zdroj mění** — rada zasedá po dvou týdnech, takže týden bez usnesení je normální stav, kdežto tři týdny bez pohybu na úřední desce nikoliv. Bez tolerance by se hlásil poplach skoro každý druhý týden a přestal by být slyšet.

---

## Web

```bash
cd web
npm run build      # astro build + pagefind
npm run preview
```

### Nasazení na Vercel

Konfigurace je ve **dvou souborech schválně**. Vercel čte `vercel.json` z adresáře nastaveného jako Root Directory:

| Root Directory | přečte se | výsledek |
|---|---|---|
| kořen repozitáře (výchozí) | `/vercel.json` | build se spustí ve `web/`, výstup `web/dist` |
| `web` | `/web/vercel.json` | build se spustí přímo tam |

Obojí vede ke stejnému výsledku, takže nasazení **nezávisí na tom, jestli si někdo v administraci vzpomene Root Directory přepnout**. Bez kořenové konfigurace Vercel na kořeni nenajde žádný framework, nenasadí nic a každá adresa vrátí `404 NOT_FOUND`.

Build musí běžet **s celým checkoutem** — web čte `data/` a `config/` z kořene repozitáře, ne z `web/`. Cestu jde přebít proměnnou `MARIANKY_DATA`.

**Dvě věci, na kterých to spadlo v praxi:**

1. **Chybějící větev `main`.** Vercel má výchozí produkční větev `main`; když v repozitáři není, neproběhne žádné produkční nasazení a produkční adresa vrací 404 — i když se deploy „povede". Buď musí `main` existovat, nebo se v *Settings → Git → Production Branch* nastaví jiná.
2. **`vercel.json` nesmí obsahovat cizí klíče.** JSON nemá komentáře a Vercel schéma odmítá i klíč typu `_comment` chybou *„should NOT have additional property"*. Vysvětlivky patří sem do dokumentace, ne do konfigurace.

Když adresář s daty není vidět, build projde, ale do logu vypíše `[mariánky] POZOR: adresář s daty neexistuje`. Bez toho by prázdný web vypadal jako stav světa, ne jako špatná konfigurace.

**Portál je veřejný** — žádné heslo, žádné přihlášení, indexace povolená. Dřív neveřejnost zajišťovala neznámá adresa (`robots.txt` s `Disallow: /` a `noindex` na každé stránce); to skončilo. Kdo hledá, jak zastupitel hlasoval nebo kam tečou peníze města, má sem dojít z vyhledávače.

Z veřejnosti plynou dvě pravidla pro obsah, která jinak nutná nebyla:

- **Jméno hosta komise se nezobrazuje.** V datech zůstává, na stránce ne. Stopa je o organizaci; jméno konkrétní osoby vedle částky ze smluv jejího zaměstnavatele je narážka, ne zjištění.
- **Spojení s nízkou jistotou se nerozbaluje samo.** Zhruba každé druhé je vedle (měřeno). Vedle jistějších by se četlo jako rovnocenné zjištění a dá se vyfotit bez štítku „odhad“ — je proto pod `<details>` s naměřenou úspěšností v popisku.

Do gitu jde **extrahovaný text zpravodaje, ne PDF** — originály mají 1,7 GB. Bez toho textu by web na Vercelu neměl z čeho archiv postavit.

---

## Když něco selže

| Příznak | Příčina | Co s tím |
|---|---|---|
| `503` z portálu usnesení | chybí `User-Agent` | `core.fetch()` ji posílá; vlastní klient si ji musí přidat |
| `500` z AJAX výpisu usnesení | chybí `X-Requested-With: XMLHttpRequest` | předat přes `headers=` |
| rozsypaná čeština | odpověď nemá v `Content-Type` charset | `core.fetch()` to řeší; vlastní klient musí dekódovat sám |
| `000` / reset spojení z `muml.cz` | vyčerpaný sdílený strop, nejspíš náš vlastní | **počkat** (trvalo ~90 min); spustit odjinud nepomůže, strop je na webu města, ne na nás. Tempo drží `core.fetch()` |
| `429` z YouTube | omezení sdílené adresy | spustit z vlastní sítě |
| `302` na přihlášení z Hlídače | chybí nebo je neplatný token | zkontrolovat `.env` |
| `apt-get` selže na 404 u poppleru | zastaralý index | nejdřív `apt-get update` |
| `ImportError: Modest backend is deprecated` hned na prvním modulu | nainstalovaný `selectolax` 1.0+, který zrušil `selectolax.parser` | `pip install "selectolax<1"`; tím padaly běhy 4., 11. a 18. 10. 2026 |
| web města po volbách ukazuje staré zastupitelstvo | mění ho se zpožděním | nic — `muml.py` to pozná (`web_zaostava_za_volbami`) a přehled bere složení z výsledků ČSÚ (`lib/zastupitelstvo.py`) |

---

## Na co si dát pozor v datech

Věci ověřené v praxi, které vypadají jako chyba, ale nejsou — nebo naopak.

- **Portál vede všech 12 349 hlasování jako „schváleno"**, včetně tří, kde je proti víc hlasů než pro. Pole `vysledek` proto **není spolehlivý údaj** — pracuj s počty hlasů.
- **Příznak „omluven" ve starších datech neexistuje** (zastupitelstvo od 2019, rada od 2023). Mimo spolehlivé období se smí ukazovat jen souhrnná neúčast, nikdy rozpad na omluvené a neomluvené. Jinak by z jednoho zastupitele vyšlo 793 neomluvených absencí — což je tvrzení o zdroji, ne o člověku.
- **`vazba_na_politiky` u smluv je vždy `null`**, protože API Hlídače to pole nevyplňuje. Je to *neznámo*, ne ověřená nula. Vazby na politiky dokládá `pipeline/propojeni.py` přes angažmá osob ve firmách.
- **Registr smluv začal 1. 7. 2016**, usnesení máme od 2012. U starších usnesení „smlouva nenalezena" neznamená nic.
- **Fyzické osoby jsou v usneseních anonymizované** (`*****`), takže se párují jen přes IČO, které u nich zdroj většinou nemá.
- **Směr peněz u nájmů a prodejů majetku je v registru nespolehlivý.** Zveřejňovatel (město) se zapisuje do pole `platce` i tam, kde peníze inkasuje. Z toho vycházelo, že město platí kavárně Café Classic 16 milionů — přitom kavárna platí nájem za prostor na Hlavní 131, který město vlastní. Takové smlouvy (623 z 6 521, celkem 314 mil.) nesou `smer_jistota: "neprukazne"` a v agregaci mají vlastní směr `neurcen`; **do součtů výdajů ani příjmů nevstupují**. Směr se schválně NEPŘEPISUJE podle klíčových slov — otočit ho dohadem by jednu domněnku nahradilo druhou.
  **Zbytková nepřesnost:** pravidlo pozná jen smlouvy, které mají nájem či prodej v předmětu. Smlouva pojmenovaná pouze adresou (u Café Classic „Cafe Classic – Hlavní 131", 8,2 mil.) projde dál jako výdaj, i když jde nejspíš o tentýž nájemní vztah. U protistran, kde je aspoň jedna smlouva neprůkazná, to přehled firem uvádí větou „u dalších smluv směr peněz určit nelze".
- **TDS je městská firma**, ne cizí dodavatel. Peníze, které jí od města tečou, jsou vnitřní převod a musí být takto označené.
- **Nemocnice už městu nepatří.** Sleduje se dál, ale do součtů holdingu nevstupuje.
- **Řetěz usnesení → smlouva** je odhad. Vysokou a střední jistotu lze publikovat jako zjištění, **nízkou jen jako označenou domněnku**.
- **Návrh, který komise nepřijala, není doporučení.** Zápisy to říkají až za hlasováním („PRO: 4 PROTI: 2 … Navržené usnesení nebylo přijato"). Takový bod má `prijato: false`, mezi doporučení se nepočítá a do řetězu na radu nevstupuje — jinak by tvrdil pravý opak toho, co komise rozhodla. Opačný doklad („K tomuto bodu bylo přijato usnesení") dává `true`; kde zápis mlčí, zůstává `null`: **kvórum komisí odsud vidět není** a dopočítávat přijetí z počtu hlasů by byl dohad.
  **Výsledek se hledá jen v okolí téhož bodu.** První verze brala pevných 250 znaků za blokem a přetekla do dalšího bodu: u zápisu Komise sociální a zdravotní z 1. 11. 2023 stálo nad usnesením „K tomuto bodu bylo přijato usnesení" a hlasování 4–0–0, ale o dva body dál „K tomuto bodu nebylo přijato žádné usnesení" — a přijaté doporučení kvůli tomu vyšlo jako zamítnuté. Okno teď končí na hranici dalšího bodu.
- **Stavová věta nad usnesením zdvojuje záznam.** Zápisy Komise sociální a zdravotní píšou „K tomuto bodu bylo přijato usnesení. Usnesení: Komise doporučuje…", takže tentýž návrh vyjde jednou s hlavičkou a jednou bez ní. Slučuje se jen tehdy, když je delší text **přesně** stavová věta plus ten kratší — jinak by se zahodil případ, kdy blok spolkl dvě různá usnesení a to druhé žije jen uvnitř toho delšího.
- **Výsledky hlasování přicházejí na portál později než usnesení.** Jednání stažené hned po zveřejnění má body bez výsledku a bez `hlasovani_id`, a sběrač hlasování je pak přeskočí jako nespojené. Inkrementální běh se k uloženému jednání dřív nevracel, takže zasedání zastupitelstva 20. 7. a 8. 9. 2026 zůstala bez 18 jmenovitých hlasování, dokud to neodhalil kontrolní součet v `pipeline.profily` („příležitosti nesedí s rejstříkem hlasujících"). `scrapers/usneseni.py` teď jednání z posledních 180 dní, kterým výsledek chybí, stahuje znovu a obchází u nich cache detailů. Starší jednání bez výsledku (2012, 2018…) jsou trvalý stav zdroje a znovu se nestahují.
  Kontrolní součet proto může hlásit nesoulad i tehdy, když je sběr v pořádku: u 132. schůze rady (13. 10. 2026) portál ještě 4. 11. 2026 u každého bodu říkal „Výsledky hlasování se zpracovávají“, ale v seznamech hlasů jednotlivých členů těch 8 hlasování už počítal. Rejstřík hlasujících je tak o 8 napřed u všech sedmi radních a `pipeline.profily` to hlásí jako chybu. Není co opravovat — jakmile portál výsledky vydá, opakované stažení je dotáhne a součet sedne.
- **Zápisy komisí máme od roku 2015**, usnesení rady od 2012. U starších usnesení „doporučení komise nenalezeno" neznamená nic. Zápisy navíc zveřejňuje jen sedm komisí ze sedmnácti orgánů — u zbytku přehled nevidí, co navrhly.
- **Zkratky komisí (KS, KK, KŠ) jsou v usneseních dvojznačné** — KS je Komise sportu i Komise smart city. Doložené projednání se proto uloží jen tehdy, když se kromě názvu trefí i **datum konkrétního zápisu**; když téhož dne jednaly dvě komise a usnesení nerozlišuje která, spojení se zahodí.
