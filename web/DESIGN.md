# Design webu — závazná specifikace

Kdo staví web, drží se tohohle. Barvy grafů **nejsou věc vkusu** — byly ověřeny validátorem na barvosleposti a kontrast proti povrchům tohoto webu. Neměň je bez opětovné validace.

---

## 1. Identita

**Od prosince 2026 web nese značku Mariánky ve variantě „Hlas!“** (manuál
`Marianky-manual.pdf`, paleta A) a sdílí ji s FB stránkou „Mariánky – víte, co se
děje“ (repo marianky-fb) i s lepsiml.cz: krémový papír, tmavě zelenomodrá čerň
`#101F21`, tyrkysová jen jako akcent, Be Vietnam Pro na titulky i text, JetBrains
Mono na metadata, mírně zaoblené rohy. Hlavička je krémová s tmavou linkou dole,
patička noční `#0C1C1C`. Výchozí motiv je světlý; přepínač motivu (světlý / tmavý /
podle systému) a odkaz na Facebook bydlí v patičce. Platné hodnoty tokenů žijí v
`src/styles/global.css` — tam je jediný zdroj pravdy; ukázky níže jsou orientační.

```css
:root {
  --paper:      #FAF8F3;   /* plocha stránky (papír) */
  --surface:    #FFFFFF;   /* karty, povrch grafů */
  --surface-2:  #EAF5F3;   /* světle tyrkysová plocha */
  --ink:        #101F21;   /* text, bublina loga */
  --ink-soft:   #5C6869;
  --rule:       #E8E8E8;
  --accent:     #00655E;   /* odkazy a text v tyrkysové, AA na papíře */
  --zlata:      #00B2A8;   /* jasná tyrkysová, vykřičník v logu — jen linky, pruhy a plochy, nikdy text */
  --radius:      14px;     /* karty, fotky */
  --radius-maly: 8px;      /* tlačítka, štítky, pole */
}
```

Token `--zlata` se jmenuje podle dřívější zlaté; přejmenovat ho by znamenalo sáhnout do stovek pravidel, proto zůstal a nese tyrkysovou.

Tmavý režim „noc“ (deklarovat pod `@media (prefers-color-scheme: dark)` s guardem `:root:not([data-theme="light"])` **i** pod `:root[data-theme="dark"]`):

```css
--paper: #0C1C1C;  --surface: #132628;  --surface-2: #1A2F31;
--ink-soft: #AAB6B6;  --ink-faint: #8D9A9A;
--rule: #26393B;  --rule-soft: #1D3032;  --accent: #6DDFCF;  --accent-kontrast: #0C1C1C;
```

**Pravidlo:** žádná barva nesmí být definovaná jen uvnitř media query nebo `[data-theme]` bloku. Vše přes tokeny, jinak se stránka rozbije ve výchozím „system" režimu.

### Logo Hlas!

Tmavá řečová bublina s bílým **ML** a tyrkysovým **!** (`src/components/LogoHlas.astro`,
inline SVG). Vedle ní stojí jméno **MARIÁNKY** a pod ním „víte, co se děje“. Barvy
bere z proměnných `--logo-bublina`, `--logo-pismo` a `--logo-vykricnik`, takže se
na noční ploše (tmavý motiv, patička) bublina obrátí na papírovou a písmo na tmavé.
Pod 24 px se kreslí bez ocásku (`bezOcasku`) — favicon (`public/favicon.svg`, barvy
natvrdo, favicon nemá odkud barvu zdědit) i malé ikony. Médium se jmenuje
**Mariánky**, i v titulku stránky, RSS, e-mailech a v `NAZEV_WEBU`.

- **Favicon musí být platné XML.** Ověřit `python3 -c "import xml.dom.minidom,sys; xml.dom.minidom.parse('web/public/favicon.svg')"`.
- Logo se nepřebarvuje mimo tři proměnné, nekreslí se na fotku a vykřičník nikdy nedostane jinou barvu než tyrkysovou.
- Obrázek pro sdílení (`public/og-obrazek.png`) dělá `scripts/og-obrazek.mjs`; po změně značky ho spustit znovu.

### Hlavička a patička

- Hlavička: logo, nabídka ve čtyřech skupinách, hledání. Nic dalšího — přepínač motivu a Facebook jsou v patičce.
- Pod 52rem se nabídka schová za tlačítko **Menu** dřív, než by se zalomila do dvou řádků. Bez JavaScriptu zůstane vidět celá (třída `js-menu` na `<html>`). Escape menu zavře.
- Lupa i Menu mají na mobilu cíl aspoň 44 px (2.75rem).
- Patička je noční (`#0C1C1C`): logo, Facebook a přepínač motivu nahoře, pod nimi sloupce odkazů podle nabídky.

### Znak kolonády

Kolonáda (klenutý oblouk s kupolí, dva krajní pilíře a mezi nimi pět sloupů) zůstává jako grafický prvek sekcí a předělů, logem už není. Výšky sloupů drží poměr smluv města v registru za roky 2022–2026 (634, 608, 786, 792, 445). **Je to značka, ne graf** — poměr zůstává pevný.

Konstrukce ve `viewBox 0 0 64 64` (`src/components/Znacka.astro`):

| díl | geometrie |
| --- | --- |
| základna | `x 3.6, y 56, š 56.8, v 3.4, rx 1.7` |
| oblouk | `M9.4 30 A22.6 22.6 0 0 1 54.6 30`, tah 3.1; archivolta `M14.2 30 A17.8 17.8 0 0 1 49.8 30`, tah 1.1 |
| kupole | makovice `cy 1.15 r 0.95`, klenba `y 4.2`, sokl `y 4.1` — **nad** vnější hranou oblouku (`y 5.85`), jinak se schová za něj |
| pilíře | dřík `x 6.8 / 52.0, š 5.2, y 30.5–53.5`; hlavice a patka `x 5.4 / 50.6, š 8.0, v 1.9` |
| sloupy | `x 15.8` s krokem `6.8`, šířka `5.2`, patka na `y 56`, nejvyšší 26 jednotek |

- Kreslí se přes `currentColor`, druhý a čtvrtý sloup přes `var(--zlata, currentColor)` — rytmus, ne údaj.
- Držet čitelnost v 16 px.

### Detail

Identitu dělá detail, ne jen barva: tyrkysová linka u úvodního odstavce, tyrkysový vlas pod nadpisem sekce, arkáda kolonády jako předěl (`.kolonada-predel`), zaoblené karty a fotky. Pod každou datovou stránkou je pás „Sledujte nás, ať to víte první“ s odkazem na FB a formulářem newsletteru (na `/odber` se nekreslí, `bezPasuSledujte`).

- **Barvy grafů se nemění.** `--g1…--g6` a `--r1…--r8` jsou ověřené validátorem; přebarvit je kvůli sladění s tyrkysovou by tu validaci zahodilo.
- **Jasná tyrkysová (`--zlata`) nikdy nenese text.** Text a odkazy jdou přes `--accent`.

### Na první pohled

U každé stránky platí otázka: **vidí čtenář hned nahoře něco zajímavého?** Proto stránka začíná větou s odpovědí (`<Odpoved>`) a dlaždicemi s čísly (`<Dlazdice>` nebo `.prvni-pohled`). Čísla v nich se počítají z dat stránky, nikdy se nepíšou ručně. Seznam zpráv začíná třemi nejnovějšími zprávami jako kartami s ilustrační fotkou (`.karty-zprav`).

### Typografie

- Nadpisy H1–H3: `"Be Vietnam Pro"`, váha 800–900, bez verzálek, mírně stažené proložení.
- Text a UI: `"Be Vietnam Pro"` 400, zvýraznění 700.
- Data, IČO, částky, datum, štítky: `"JetBrains Mono"`.
- **Grafy používají výhradně sans**, i pro velká čísla.
- Kde se čísla řadí pod sebe (tabulky, osy): `font-variant-numeric: tabular-nums`.

---

## 2. Barvy grafů — ověřeno, neměnit

Validováno proti povrchům `#FFFFFF` (světlý) a `#151B17` (tmavý). Prošlo všemi kontrolami včetně odstupu při barvosleposti.

**Kategorie (max 6 + „Ostatní"), v tomto pořadí — pořadí je bezpečnostní mechanismus, ne kosmetika:**

| Pořadí | Světlý | Tmavý |
|---|---|---|
| 1 | `#2a78d6` | `#3987e5` |
| 2 | `#eb6834` | `#d95926` |
| 3 | `#1baf7a` | `#199e70` |
| 4 | `#eda100` | `#c98500` |
| 5 | `#e87ba4` | `#d55181` |
| 6 | `#008300` | `#008300` |
| Ostatní | `#898781` | `#898781` |

**Sekvenční ramp** (pro heatmapu, málo → hodně): `#cde2fb` `#9ec5f4` `#6da7ec` `#3987e5` `#2a78d6` `#256abf` `#184f95` `#0d366b`

**Chrome grafu:** mřížka `#e1e0d9` / `#2c2c2a`, osa `#c3c2b7` / `#383835`, popisky `#898781` v obou režimech.

### Nepřekročitelná pravidla

1. **Nikdy dvě osy Y v jednom grafu.** Dvě různě velké veličiny → dva grafy nebo index ke společnému základu.
2. **Barva patří subjektu, ne pořadí.** Když filtr změní počet firem, zbylým se barva nesmí přebarvit — přiřazuj barvu podle IČO, ne podle indexu v poli.
3. Sedmá a další firma se **neobarvuje novou barvou** — spadne do „Ostatní".
4. Při 2 a více sériích je **legenda vždy**; u jedné série legenda není (název grafu ji pojmenuje).
5. **Ke každému grafu patří tabulkový pohled** (rozbalovací „Zobrazit jako tabulku"). Ve světlém režimu to není volitelné — tři z barev mají kontrast pod 3:1 a tabulka je povinná úleva.
6. Popisky a čísla jsou v barvě textu, **nikdy v barvě série**.
7. Text v grafu nesmí nést význam jen barvou.

---

## 3. Grafy, které web má mít

Podklad: `data/penize/agregace/protistrany.json` a `souhrn.json`.

### 3.1 Objem plateb města po letech
Sloupcový graf, **jedna série**, bez legendy. Osa Y v Kč (zkracovat na „12,4 mil."). Hover ukáže přesnou částku a počet smluv.

### 3.2 Kdo od města dostává peníze
Skládaný sloupcový graf po letech: **6 největších dodavatelů + „Ostatní"**. Legenda povinná. Mezi segmenty **2px mezera v barvě povrchu**. Přepínač dodavatelé / odběratelé (`smer: vydaj` / `prijem`).

### 3.3 Časová osa protistran — kdo kdy začal a kdy přestal
**Heatmapa.** Řádky = protistrana (řazeno od **nejnovější poslední smlouvy**, při shodě podle objemu), sloupce = rok, sytost buňky = objem (sekvenční ramp). Původně se řadilo od roku první smlouvy; tím ale nahoře stály firmy z devadesátých let a čtenář, kterého zajímá dnešek, musel k současným dodavatelům rolovat na konec.

**Osa let běží od aktuálního roku doleva doprava do minulosti** (2026, 2025, …, 1994). Je to vědomá výjimka z pravidla „čas zleva doprava" (§3.7) a platí JEN pro tuhle heatmapu: graf je široký přes tři obrazovky telefonu a vidět je z něj jen levý kraj — kdyby tam stál rok 1994, čtenář by se k současnosti musel dorolovat, a přesně na současnost se ptá. Směr osy musí být napsaný v popisu grafu; časové osy a spojnicové grafy trendů zůstávají chronologické, tam by obrácení lhalo o vývoji.

Nad osou let jsou **pásma volebních období** se jmény starostů. Tři pravidla:

- **Význam nesou roky a jména (text), ne barva.** Střídavý podklad pásma jen odděluje sousedy; kompletní jména se stranami stojí ve větě pod grafem.
- **Podklad pásma nikdy nezasahuje do buněk** — tónovat celé sloupce by posunulo vnímané odstíny rampy a heatmapa by lhala o částkách. Mezi obdobími je jen tenký svislý předěl.
- **Rok voleb patří končícímu období.** Komunální volby jsou na podzim, většinu roku úřadovalo staré vedení — a musí to být napsané u grafu, ne jen v kódu (`web/src/lib/obdobi.ts`).

Tohle je hlavní graf celého dashboardu a rozhoduje o něm jeden detail:

> **Rok bez peněz musí vypadat jinak než rok s malou částkou.** Prázdná buňka = barva povrchu s tenkým rámečkem, nikdy nejsvětlejší krok rampy. Jinak graf lže o tom, kdy firma začala a přestala brát.

V datech chybějící rok znamená nulu — do osy ho **doplň jako nulu**, nepřeskakuj ho, jinak se časová osa scvrkne a posune.

Hover na buňku: firma, rok, částka, počet smluv. Klik: detail protistrany.

### 3.5 Vlastnictví se nesmí slít — jinak graf tvrdí opak

U každého pohledu na peníze musí být vidět, jestli protistrana **patří městu**, nebo je cizí. Není to kosmetika, je to rozdíl mezi pravdou a opakem:

> Z 1,34 mld. Kč u „dodavatelů s vazbou na politiky" připadá **99,1 % na vlastní organizace města** — technické služby, orchestr, infocentrum, sportoviště. Mimo město jde **11,5 mil. Kč, tedy 0,9 %**.

Bez odlišení by přehled hlásil miliardu odteklou firmám napojeným na politiky. Ve skutečnosti město platí své vlastní organizace a „vazba na politiky" znamená, že v jejich dozorčích radách sedí zastupitelé — což je jejich úkol.

Totéž platí pro TDS, největšího příjemce peněz od města: je to **městská firma**, ne cizí dodavatel.

Proto: sloupec vlastnictví v tabulkách, přepínač „všechny / jen mimo město" u grafů, a věta, která rozdíl pojmenuje.

### 3.6 Mapy

Kreslit jako **SVG generované při buildu z GeoJSON**, stejně jako ostatní grafy. Žádná mapová knihovna: data jsou známá při buildu a runtime knihovna by jen zpomalovala. Jediná výjimka z pravidla „nic z cizího serveru“ je podkladová mapa na `/mapa`: dlaždice OpenStreetMap, které prohlížeč stáhne, až když se čtenář k mapě posune. U mapy musí být uvedení autorů („přispěvatelé OpenStreetMap“) a věta, že podklad jde z cizího serveru. Vrstvy samotné zůstávají SVG z buildu a fungují i bez podkladu.

Souřadnice převádět do jednotné projekce při buildu. Vždy uvést **zdroj a licenci** dat (OpenStreetMap to vyžaduje).

**Volební mapa má vestavěnou past.** Barví se plocha, ale volí lidé — velký okrsek s hrstkou voličů zabere na mapě víc místa než hustě obydlený panelák. Mapa proto **nikdy nesmí stát sama**: vedle ní patří sloupcový graf nebo tabulka s počty voličů, aby šlo poznat, že rozlehlá barevná plocha nemusí znamenat mnoho hlasů. K okrskům vždy uvádět **absolutní počty**, ne jen procenta.

Barvení podle **účasti nebo podílu** → sekvenční rampa. Barvení podle **vítězné strany** → kategoriální paleta, max 6 + „Ostatní", a stranám se barva přiřazuje podle jejich identity, ne podle pořadí ve výsledku.

Okrsky se v čase mění — když se srovnávají volební roky, musí to být u mapy napsané. Zdroj sám u polygonů uvádí šest různých dat platnosti, a **shodné číslo okrsku neznamená shodné území**.

**U komunálních voleb se nesmí srovnávat hlasy s účastí.** Volič má tolik hlasů, kolik se volí zastupitelů, takže „platných hlasů" je 70 704 při 10 008 voličích. Kdo ta dvě čísla postaví vedle sebe jako srovnatelná, vyrobí nesmysl.

Pravidlo o doprovodu mapy **je vynucené v kódu**, ne jen popsané: komponenta mapy s barvením ploch se bez doprovodných absolutních počtů nevykreslí a napíše proč. Zapsané pravidlo se dá přehlédnout, vynucené ne.

### 3.7 Časové osy

Vodorovná osa, události jako značky, čas zleva doprava. U delších období osa **nesmí přeskakovat prázdné roky** — mezera je informace stejně jako značka.

Události se liší jistotou a **jsou tři, ne dvě** — původně tu stály jen „fakt" a „nízká jistota", data ale rozlišují i třetí případ:

| stav | co znamená | jak vypadá |
|---|---|---|
| `fakt` | doložený údaj | plná značka |
| `sporne` | **doložený** údaj, ale prameny se rozcházejí (např. založení Teplé 1193 vs. 1197) | jiný tvar značky + rozpor vypsaný slovy |
| odhad | spojení dopočítané párováním, se stupněm jistoty | slabší značka, u nízké jistoty výslovná výhrada |

Rozdíl mezi `sporne` a odhadem je podstatný: **sporný údaj je doložený, jen si zdroje odporují** — není to náš dohad. Slít je dohromady by křivdilo oběma směry.

Odlišuj **tvarem, ne jen barvou** — barva sama nesmí nést význam.

Totéž platí i mimo osu, kdekoliv stojí odhad vedle doloženého údaje. Na `/komise` je vedle sebe „usnesení rady jmenuje tuhle komisi i datum jejího jednání" (citace ze zdroje) a „komise doporučila něco, co zní jako pozdější usnesení" (náš dohad). Rozdíl nese **tvar rámečku štítku**: `znacka--dolozeno` má plnou linku, `znacka--odhad` přerušovanou — a slovo „odhad" je i v textu štítku, ne jen v jeho vzhledu. Kdo štítek nevidí, musí se to dočíst.

Když je na ose hodně událostí, nekresli je jako jednotlivé značky: **900 překrytých koleček neříká nic**. Shlukuj je a velikost značky odvoď od počtu.

U osy jedné entity (osoba, firma, téma) uvádět, z jakých zdrojů se skládá — jinak vypadá jako úplný obraz, ačkoliv obsahuje jen to, co je v našich datech.

### 3.8 Znaky sekcí a grafický rozcestník

Rozcestník je grafická navigace na úvodní stránce. Na telefonu nese význam obraz a krátký název, od 34 rem výš přibývá popis. Znak sekce se opakuje u nadpisu té stránky, aby čtenář poznal, že je tam, kam klikl.

**Znak není ikona.** Projekt nemá ikonovou sadu a mít ji nemá — obrazová složka je datová, doplněná fotografiemi města (§3.10). Znak je miniaturní graf ze skutečných dat té sekce: sloupce ročních výdajů u peněz, skutečná hranice katastru z RÚIAN u mapy, 21 teček u zastupitelstva. Kdo sem vloží piktogram, mění identitu, ne detail.

Nepřekročitelná pravidla:

- **Znak nesmí kreslit konstantu.** Když má řada ve všech bodech stejnou hodnotu, netvrdí vývoj — patří tam číslo, ne graf. Hlídá to `kontrola.py`. (Vzniklo z chyby: znak hlasování ukazoval „podíl schválených návrhů", jenže zdroj zveřejňuje jen schválená hlasování, takže podíl byl vždy 100 %.)
- **`null` je mezera, nula je nula.** Chybějící hodnota dostane tečkovanou patku u osy, aby mezera nešla přečíst jako konec dat. Nulová hodnota dostane 1px proužek, aby se nula a neznámo nekreslily stejně, tedy nijak.
- **Znak sám nikdy nenese informaci.** Vedle něj je vždy číslo a slovo; pro čtečku je `aria-hidden`, protože totéž je vedle napsané.
- **Sekce bez dat dostane přerušovaný rám**, ne prázdnou plochu. Prázdná plocha by tvrdila, že sekce je prázdná — přitom jen nevíme.
- **Druhá série se kreslí na vrcholu sloupce**, ne vedle něj, když je částí celku (nejednomyslná hlasování z celkových). Vedle by to byly dvě veličiny a součet by přestal platit.
- **Žádný runtime JavaScript.** SVG vzniká při buildu z `data/znaky/sekce.json`, který počítá `pipeline/znaky_sekci.py`.

### 3.9 Schémata

Osm diagramů na `/diagramy`, plus výběr na stránkách sekcí. Data počítá `pipeline/diagramy.py`, SVG skládá `web/src/lib/diagramy.ts` při buildu.

Typy: `strom` (holding, vedení), `tok` (týdenní běh, řetěz usnesení → smlouva), `sit` (osoby ↔ firmy, zdroje ↔ sekce), `mysl` (číselník témat), `erd` (datový model).

Nepřekročitelná pravidla:

- **Schéma se nekreslí v kreslicím nástroji.** Obrázek nakreslený jednou by za měsíc tvrdil něco, co už neplatí, neuměl by tmavý motiv a musel by se odněkud načíst. Schéma vzniká z dat při buildu.
- **Ke každému schématu patří tabulka s týmiž údaji.** Není to doplněk jako u grafů — schéma se nedá přečíst čtečkou, vytisknout na úzký papír ani zobrazit na telefonu bez rolování. Tabulka nese totéž a je čitelná vždycky.
- **Zjištěné se nesmí plést s tvrzeným.** Šest schémat je z dat města; mapa zdrojů a datový model stojí na `config/diagramy.json`, což je znalost o projektu. U obou je to napsané.
- **Přerušovaný obrys znamená „nepatří do celku" nebo „je to odhad".** Nemocnice mimo holding, nízká jistota u řetězu, nejednoznačná identita u propojení. Totéž pravidlo jako u značek na časové ose (§3.7).
- **Barvy jsou tokeny, nikdy hexy**, a legenda musí používat tytéž klíče, jaké nesou data. (Vzniklo z chyby: legenda měla klíče `dodavatel` a `bez-vazby`, data `obchoduje-s-mestem` a `bez-vazby-na-mesto` — vzorky vyšly bílé.)
- **Schéma se nezmenšuje pod čitelnost popisků.** Kreslí se na pevnou šířku a plocha roluje do strany (`.diagram-plocha`), stejně jako grafy. Rolovatelná oblast musí být dosažitelná klávesnicí.
- **V síti se dá klepnout na uzel** a zvýraznit jeho spojení; funguje to oběma směry a klávesnicí (`role="button"`, Enter i mezerník, Escape ruší). Nevybrané uzly se **ztlumí, nezmizí** — skryté by tvrdily, že tam nic není, a je to napsané i v textu nad schématem. Je to jediná výjimka z pravidla „nic se nezeslabuje opacitou": bez ztlumení nemá výběr žádný účinek. Barvu uzlu výběr nemění, protože barva nese vztah firmy k městu.
- **Sloupce sítě se řadí barycentricky**, ne abecedně. Abecední pořadí vyrobilo z 72 čar klubko, ve kterém nešlo nic sledovat. Pořadí je pouze vizuální — nic neskrývá.
- **Cizí data jdou do SVG výhradně přes `esc()`.** Názvy firem, jména a odbory pocházejí z cizích zdrojů.

### 3.10 Fotografie

Od prosince 2026 web používá fotografie. Důvod: bez nich nebylo z úvodní stránky poznat, o kterém městě je, a vypadala jako šablona. Fotka má říct „Mariánské Lázně" dřív, než kdo přečte první slovo — nic víc.

Nepřekročitelná pravidla:

- **Jen skutečné fotografie skutečných míst ve městě.** Žádná fotobanka („radnice obecně", „lidé u počítače"), nic vytvořeného umělou inteligencí.
- **Jen s jasnou licencí.** Většinu fotek nafotila redakce (autor „Redakce“), zbytek je z Wikimedia Commons pod CC BY nebo CC BY-SA. Firemní fotky, fotky z webu města ani z novin sem nepatří, dokud k nim není písemný souhlas.
- **Každá fotka má pod sebou místo a autora** (u Commons i licenci). Úplný seznam s odkazem na originál je na `/zdroje#fotografie`. Obojí se píše z jednoho rejstříku `src/lib/fotky.ts` — fotka, která v něm není, se na web nedostane.
- **U zprávy je fotka ilustrační a je to u ní napsané.** Zprávy vznikají z dokumentů, ne z reportáže; snímek nesmí předstírat, že dokumentuje popisovanou událost.
- **Tři pevné ořezy** (`components/Fotka.astro`): `hero` přes celou šířku, `hlavni` 4 : 3 u hlavní zprávy, `pruh` nad blokem. Jiný poměr stran se nepřidává — jednotné ořezy dělají z různorodých snímků jednu řadu.
- **Fotek je málo.** Jedna v hero, ilustrační u karet zpráv, jedna jako předěl. Datové stránky (peníze, hlasování, usnesení) fotky nemají; tam nese obraz graf.
- **Na fotce nikdy neleží text**, kromě popisku s autorem na úvodní fotce. Nadpis stojí na papíře vedle ní nebo pod ní.
- Soubory leží v `src/assets/fotky/` v šířce nejvýš 1 920 px; AVIF a WebP v potřebných šířkách vyrábí build.

### 3.11 Úvodní stránka

Podle manuálu (str. 16): **jedna hlavní zpráva** (fotka vlevo, titulek, celý perex a odkaz vpravo; na mobilu pod sebou), pod ní **tři další zprávy jako titulky s datem**, pak **uzavřený týden** s obdobím v nadpisu („Uzavřený týden 29. listopadu až 6. prosince 2026“) a odkazem na celé vydání, potom starší zprávy, pruh „Tento týden“, dva velké bloky (tisícovka, sliby), odběr, sledovaná témata a **Facebook až po vlastním obsahu**.

- **Nad hlavní zprávou nestojí další velký nadpis ani datum týdne.** H1 je skrytý pro čtečky; datum zprávy a období týdne se dřív pletly.
- **Žádné useknuté věty.** Vedlejší zprávy nesou jen titulek a datum, ne perex ořezaný na pět řádků.
- **Nerovná hierarchie.** Jedna věc je velká, ostatní jsou řádky.
- **Číslo nikdy nestojí samo.** Tři čísla s větou, co znamenají a s čím je srovnat, místo šesti počitadel.
- **Provozní věci nejsou na titulce.** Stav sběru, deník změn a metodika žijí na `/o-prehledu`; titulka z nich nese jednu větu se stavem posledního běhu — zamlčet se nesmí.

### 3.4 Dlaždice nad grafy
Celkový objem · počet protistran · kolik z nich je aktivních · K-index (se stavovou barvou a **vždy i textovým popiskem**, ne barvou samotnou).

---

## 4. Struktura webu

**Nabídka** (`lib/sekce.ts`, `NABIDKA`) má tři skupiny podle otázky, kterou si čtenář klade, pak „Hledat“ a nakonec Archiv:

- **Co se děje**: týdenní přehled (úvod), zprávy (jen když nějaká vyšla), zpravodaj, témata
- **Kdo rozhoduje**: usnesení, hlasování, lidé, komise, vysvědčení koalice, slibník, žádosti o informace
- **Kam jdou peníze**: peníze města, tisícovka, hospodaření, firmy, kdo sedí v jakých firmách
- **Hledat**
- **Archiv**: od usnesení k penězům, schémata, mapa, čísla o městě, historie, volby, účet období, zdroje, o přehledu

`SKUPINY` a `VSECHNY_SEKCE` jsou z nabídky odvozené a obsahují jen sekce s vlastními daty (rozcestník, tabulka stavu sběru). Novou sekci přidejte do `NABIDKA`, nikam jinam.

| Cesta | Obsah |
|---|---|
| `/` | Úvod (§3.11): fotka a hledání, pruh „Tento týden", hlavní zpráva, tři čísla, „Jak město funguje" (kdo rozhoduje, co městu patří, sportovní kluby), rozcestník se znaky sekcí, sledovaná témata |
| `/o-prehledu` | Co web je a kdo za ním stojí, deník změn a tabulka stavu sběru pro všechny sekce (data na disku · data k · poslední běh · odkud) |
| `/vydani/[id]` | Archiv vydání |
| `/usneseni` | Usnesení, filtr podle orgánu, roku a tagu |
| `/hlasovani` | Hlasování, **filtr podle tagu** — výslovné přání zadavatele |
| `/hlasovani/tag/[tag]` | Hlasování k jednomu tématu |
| `/lide` · `/lide/[id]` | Kdo je kdo, profil s hlasovací historií a sekcí „Kde je aktivní" |
| `/propojeni` | Kdo ze samosprávy sedí ve kterých firmách |
| `/retez` | Řetěz usnesení → smlouva → peníze, vždy s uvedenou jistotou |
| `/komise` | Komise a výbory, co navrhly a co s tím rada udělala — doložené odděleně od odhadu |
| `/penize` | Dashboard s grafy výše |
| `/penize/[ico]` | Detail protistrany — co dostala a kdy |
| `/hospodareni` | Rozpočet města z Monitoru státní pokladny: příjmy a výdaje po letech, saldo, struktura, plnění plánu, majetek a dluhy, výkazy organizací. Covidová léta 2020–2021 jsou v grafech vyznačená pásmem s popiskem a větou s čísly. Vše po konsolidaci; rozpracovaný rok se do meziročních grafů nekreslí |
| `/tisicovka` | Rozpočet přepočtený na jednoho obyvatele a na pomyslnou tisícovku výdajů. Vždy s větou, že to není osobní daň — rozpočet plní hlavně sdílené daně |
| `/slibnik` | Úkoly z textů usnesení („ukládá…") s termíny a doloženými návaznostmi. NIKDY netvrdí „nesplněno" — kontrola plnění je jen v neveřejné příloze a stránka to říká nahoře, ne pod čarou |
| `/ucet-obdobi` | Účet volebního období: nejtěsněji schválená hlasování, účast, shoda s klubem (jen z hlasování, kde se klub sám rozdělil; pod 10 dělených hlasování se procento neuvádí). Past zdroje „zveřejňují se jen schválená hlasování" stojí v úvodu stránky |
| `/vysvedceni` | Vysvědčení koalici 2022–2026: projekty z portálu koalice proti registrům. Fakta se zdrojem zvlášť od známky; „nedohledáno" není „nesplněno" |
| `/komise` | Komise a výbory, co navrhly a co s tím rada udělala — doložené odděleně od odhadu |
| `/informace` | Žádosti o informace podle zákona 106/1999 Sb. |
| `/lide` · `/lide/[id]` · `/firmy` · `/firmy/[ico]` | Lidé a firmy |
| `/volby` · `/mapa` · `/statistika` | Volby po okrscích (mapa vždy s absolutními počty), mapa z geodat, časové řady ČSÚ |
| `/diagramy` | Schémata z dat (§3.9) |
| `/historie` | Dějiny po obdobích a datované události |
| `/zpravodaj` · `/zpravodaj/[id]` | Archiv článků |
| `/zdroje` | Zdroje a poděkování, živá čísla o pokrytí, seznam fotografií s autory a licencemi |
| `/temata/[tema]` | Časové osy témat |
| `/hledat` | Fulltext přes vše (Pagefind) |

## 5. Provoz

- Astro, statický výstup, deploy na **Vercel**.
- Fulltext **Pagefind** — musí zvládat českou diakritiku.
- **Veřejný přehled, bez přihlášení.** Dřív neveřejnost zajišťovala neznámá adresa a v hlavičce stálo `noindex`; portál je teď veřejný záměrně — kdo hledá, jak zastupitel hlasoval, má sem dojít z vyhledávače. `robots.txt` pouští roboty dovnitř, `astro.config.mjs` má `site` a generuje se sitemap.
- **Co veřejnost mění v obsahu.** Dvě věci se kvůli ní drží jinak:
  - **Jméno hosta komise se nezobrazuje.** V datech zůstává, na stránce ne. Stopa je o organizaci; jméno konkrétní osoby vedle částky ze smluv jejího zaměstnavatele by bylo narážkou, ne zjištěním.
  - **Spojení s nízkou jistotou se nerozbaluje samo.** Měřením vyšlo, že zhruba každé druhé je vedle. Vedle jistějších by se četlo jako rovnocenné zjištění a dá se vyfotit bez štítku „odhad" — proto je pod `<details>` a v jeho popisku stojí naměřená úspěšnost.
- Adresa webu je **https://zpravy.lepsiml.cz** a je zapsaná na jednom místě: `config/zpravy.json`, pole `web`. Čte ji `astro.config.mjs` (`site`), pipeline (odkazy v e-mailech) i funkce v `api/`. Natvrdo ji nikam nepište; ve webu použijte `absolutniUrl()` z `lib/seo.ts`.
- Sitemapa (`@astrojs/sitemap`) má adresy bez lomítka na konci a `lastmod` = den buildu. `robots.txt` na ni odkazuje.
- Respektovat `prefers-reduced-motion`, viditelný stav focusu, tabulky ve vlastním `overflow-x: auto` kontejneru.

## 6. Jak píšeme

Texty na webu čte soused z Úšovic, ne úředník a ne datový analytik. Píšeme tak, jak by to jeden člověk řekl druhému u stolu.

**Kdo mluví a ke komu.** Mluvíme za sebe v první osobě množného čísla („spočítali jsme“, „nevíme“) a čtenáři vykáme („najdete“, „zkuste“). Web o sobě neříká „tento přehled“, „tahle stránka ukazuje“ ani „stránka nic nehodnotí“. Slova „občan“, „uživatel“, „žadatel“ nepoužíváme, stačí „lidé“ nebo „vy“.

**Úvod stránky.** Jedna až dvě věty, nejvýš asi 220 znaků. První věta říká, co tu člověk najde, nejlíp s konkrétním číslem nebo příkladem. Odkud data jsou, stačí jmenovat jednou a krátce („podle registru smluv“). Metodika, výhrady a vysvětlování patří dolů do bloku „Jak to počítáme“.

**Nadpisy.** Krátké, klidně jako otázka, kterou si člověk sám klade („Komu město platí“, „Kdo jak hlasoval“). Bez dvojtečky a bez dovětku za pomlčkou.

**Odkazy a tlačítka.** Sloveso a věc: „Zobrazit smlouvy“, „Celé vydání“, „Jak hlasovali“. Ne „více zde“, ne „zjistit více“.

**Čísla.** Konkrétní číslo je lepší než „řada“ a „mnoho“. Ke každému patří, čeho je a za kdy.

**Čemu se vyhýbáme** (podle toho se pozná strojový text):

- pomlčka uprostřed věty jako dramatická pauza; věta se dá rozdělit tečkou nebo spojit čárkou
- konstrukce „ne X, ale Y“, „nejde o X, jde o Y“, „netvrdí…, jen ukazuje“
- trojice za sebou („hledat, filtrovat a proklikat“), když stačí jedna věc
- pointa na konci odstavce („a právě to je to nejdůležitější“)
- ujišťování („nic se nedopočítává ani neodhaduje“, „všechno veřejné“); výhrada se řekne jednou a věcně: „Částku uvádíme jen tam, kde je v usnesení napsaná.“
- úřední a datová slova: „zdroj uvádí“, „protistrana“, „subjekt“, „agregace“, „propisuje se“, „rejstřík bodů“. Místo nich „firma“, „dodavatel“, „komu město platí“.
- slova jako „klíčový“, „zásadní“, „komplexní“, „transparentní“, „unikátní“

**Co zůstává.** Fakta, čísla, názvy zdrojů a věcné výhrady (co v datech chybí, co je odhad, jak jisté je spojení). Ty se jen řeknou jednodušeji. Když něco nevíme, napíšeme „nevíme“.

**Příklad.**
Dřív: „Kdo od města a jeho organizací dostává peníze, kolik a v jakých letech. Podklad je registr smluv přes Hlídače státu — čísla jsou z něj, nic se nedopočítává ani neodhaduje.“
Teď: „Komu město a jeho organizace platí a kolik. Vycházíme ze smluv, které musí zveřejnit v registru.“

## 7. SEO a struktura stránky

Tenhle oddíl je zadání pro každou stránku. Vyhledávače i AI vyhledávače (ChatGPT, Perplexity, Google AI) mají ze stránky hned poznat, co na ní je a k jakému datu to platí.

### 7.1 Kostra stránky

Shora dolů:

1. **Nadpis** (`titulek` / `nadpis` v `<Zaklad>`).
2. **Věta s odpovědí a datem** (`<Odpoved>`): jedna věta s hlavním číslem z dat a pod ní „Stav k …“.
3. **Data**: tabulky, grafy, seznamy.
4. **Metodika dole** (`<JakPocitame>`): odkud čísla jsou, co se nepočítá, výhrady.

Nahoru nepatří vysvětlování, jak data vznikla. Výhrada, bez které by se věta četla špatně, se řekne krátce přímo ve větě nebo hned pod ní; zbytek patří do `<JakPocitame>`.

### 7.2 Props layoutu `Zaklad.astro`

Stávající props (`titulek`, `uvod`, `aktivni`, `nadpis`, `bezNadpisu`, `bezZnaku`, `ogTyp`, `publikovano`, `rss`, `ogObrazek`) fungují dál beze změny. Nové:

| Prop | Typ | Co dělá |
|---|---|---|
| `popis` | `string` | `<meta name="description">` a og/twitter popis. Ořízne se na 155 znaků na celé slovo. Když chybí, vezme se `uvod`, pak obecný popis webu. |
| `noindex` | `boolean` | Přidá `<meta name="robots" content="noindex,follow">`. Pro 404, prázdné výsledky, stránky bez dat. |
| `jsonLd` | `object \| object[]` | Strukturovaná data stránky (hotové objekty z `lib/seo.ts`). Organization a WebSite přidává layout sám, neposílejte je. |
| `drobecky` | `{ nazev: string; cesta?: string }[]` | Drobečková navigace **bez úvodu** (ten layout přidá). Poslední položka je aktuální stránka, `cesta` u ní může chybět. Vykreslí se nad nadpisem a jde do JSON-LD jako `BreadcrumbList`. |
| `kanonicka` | `string` | Jen když se kanonická adresa liší od adresy stránky (cesta nebo absolutní URL). Jinak ji layout spočítá sám. |
| `zmeneno` | `string` (ISO) | `article:modified_time`, jen u `ogTyp="article"`. |

Layout sám dává na každou stránku: `<link rel="canonical">` (absolutní, bez query, **bez lomítka na konci**, protože Vercel má `trailingSlash: false`), `og:title`, `og:description`, `og:url`, `og:type`, `og:site_name`, `og:locale`, `og:image`, twitter karty a JSON-LD `Organization` + `WebSite` se `SearchAction` na `/hledat?q=…`.

**Popis skládejte z dat**, ze stejných čísel, která stránka ukazuje. Žádné číslo nepište natvrdo:

```astro
---
import Zaklad from '../layouts/Zaklad.astro';
import { popisZDat, jsonLdDataset } from '../lib/seo';
import { cislo, datum, kc } from '../lib/format';

const smlouvy = nactiSmlouvy();            // data stránky
const stavK = smlouvy.stavK;               // ISO datum, ke kterému data jsou
const popis = popisZDat(
  `Komu město Mariánské Lázně platí: ${cislo(smlouvy.pocet)} smluv za ${kc(smlouvy.soucet)} ` +
  `podle registru smluv, stav k ${datum(stavK)}.`,
);
---
<Zaklad
  titulek="Peníze města"
  aktivni="penize"
  popis={popis}
  drobecky={[{ nazev: 'Kam jdou peníze' }, { nazev: 'Peníze města' }]}
  jsonLd={jsonLdDataset({
    nazev: 'Smlouvy a platby města Mariánské Lázně',
    popis,
    url: '/penize',
    zdroj: [{ nazev: 'Registr smluv', url: 'https://smlouvy.gov.cz' }],
    stavK,
  })}
>
  …
</Zaklad>
```

Detail (osoba, firma, usnesení) má drobečky s odkazem na rozcestník sekce:

```astro
drobecky={[{ nazev: 'Lidé', cesta: '/lide' }, { nazev: clovek.jmeno }]}
```

Popis detailu má říkat to, co je na stránce jen o něm, ne obecnou větu sekce. Šablona, ve které se mění jen jméno, je pro vyhledávač duplicita.

### 7.3 `lib/seo.ts`

| Export | Co vrací |
|---|---|
| `popisZDat(text, max = 155)` | Text bez HTML a entit, jedna mezera mezi slovy, oříznutý na celé slovo s „…“. |
| `absolutniUrl(cesta)` | Absolutní kanonická adresa (`/penize/` → `https://zpravy.lepsiml.cz/penize`). Cizí `https://…` vrátí beze změny. |
| `jsonLdClanek({ titulek, popis, url, vydano, zmeneno?, obrazek? })` | `NewsArticle` pro zprávy. |
| `jsonLdDataset({ nazev, popis, url, zdroj?, stavK?, klicovaSlova? })` | `Dataset` pro datové stránky. `zdroj` je řetězec, `{ nazev, url? }` nebo jejich pole. |
| `jsonLdDrobecky(drobecky, aktualniCesta)` | `BreadcrumbList` (layout volá sám). |
| `jsonLdOrganizace()`, `jsonLdWeb()` | Organization a WebSite (layout volá sám). |
| `jsonLdText(data)` | JSON bezpečný do `<script>` (layout volá sám). |
| `NAZEV_WEBU`, `POPIS_WEBU`, `ADRESA_WEBU` | Jméno, obecný popis a kořen webu. |
| `JAK_VZNIKA_OBSAH` | Jediná věta o tom, jak obsah vzniká (program, jazykový model u zpráv, kontrola čísel). Kde o tom stránka mluví, použije tuhle konstantu, nepíše vlastní verzi. |

Zpráva (`/zpravy/[id]`):

```astro
<Zaklad
  titulek={z.titulek}
  ogTyp="article"
  publikovano={z.vydano}
  popis={popisZDat(z.perex)}
  drobecky={[{ nazev: 'Zprávy', cesta: '/zpravy' }, { nazev: z.titulek }]}
  jsonLd={jsonLdClanek({ titulek: z.titulek, popis: z.perex, url: `/zpravy/${z.id}`, vydano: z.vydano })}
>
```

### 7.4 `<Odpoved>`: věta s odpovědí nahoře

```astro
---
import Odpoved from '../components/Odpoved.astro';
---
<Odpoved
  veta={`Od voleb 2022 zastupitelstvo hlasovalo ${cislo(n)}krát, nejtěsněji ${datum(nejtesnejsi.den)}.`}
  stavK={stavK}
  zdroj="portál usnesení města"
/>
```

Props: `veta?: string` (nebo obsah jako slot, třeba s odkazem), `stavK?: string | null` (ISO datum, vypíše „Stav k 6. prosince 2026“), `zdroj?: string`, `zdrojUrl?: string`. Vykreslí `<p class="odpoved">`, aby šla věta ocitovat celá.

Pravidla věty: odpovídá na otázku, kvůli které člověk na stránku přišel („Komu město platí nejvíc?“), obsahuje číslo nebo jméno z dat a dá se pochopit bez zbytku stránky. Píše se podle oddílu 6. Když data chybí, věta to řekne („Za rok 2026 zatím nemáme data z registru smluv.“) a nevymýšlí náhradu. Na stránce je `<Odpoved>` jednou.

### 7.5 `<JakPocitame>`: metodika dole

```astro
<JakPocitame zdroje={['registr smluv', 'Hlídač státu']} stavK={stavK}>
  <p>Částku uvádíme jen tam, kde je ve smlouvě napsaná.</p>
</JakPocitame>
```

Props: `nadpis?` (výchozí „Jak to počítáme“), `id?` (kotva, výchozí `jak-pocitame`), `otevreno?`, `zdroje?: string[]`, `stavK?`. Je to `<details>`, takže je zavřený a nezdržuje. Odkaz `<a href="#jak-pocitame">` blok rozbalí. Patří **pod data**, na konec stránky.

### 7.6 `bezVerzalek` (`lib/text.ts`)

Názvy usnesení a firem z portálu bývají CELÉ VERZÁLKAMI. Před vytištěním je proženete přes `bezVerzalek`:

```ts
import { bezVerzalek } from '../lib/text';
bezVerzalek('TECHNICKÝ A DOPRAVNÍ SERVIS, s.r.o. (TDS)');
// → 'Technický a dopravní servis, s.r.o. (TDS)'
bezVerzalek('PRODEJ POZEMKU P.Č. 1234 V K.Ú. MARIÁNSKÉ LÁZNĚ');
// → 'Prodej pozemku p.č. 1234 v k.ú. Mariánské Lázně'
```

Mění jen text, který je celý verzálkami; smíšený text (jména osob, „ZŠ a MŠ …“) vrátí beze změny. Zkratky (RM, ZM, ZŠ, DPH, IČO, s.r.o., č.p., k.ú., římské číslice) a místní jména ze slovníku (Mariánské Lázně, Karlovarský kraj, Úšovice, Hamrníky, ulice) zachová. `jeVerzalkami(text)` řekne, jestli by se text měnil. Volejte ji při vypisování, data na disku se nemění. Chybí-li ve slovníku místní jméno, doplňte ho do `JMENA` v `lib/text.ts`.

### 7.7 Velikost stránky

**HTML jedné stránky má mít nejvýš asi 500 kB.** Delší seznamy stránkujte (`/sekce/strana/2`, s `kanonicka` na sebe sama) nebo načítejte až na kliknutí (JSON ostrůvek a skládání v prohlížeči, jako rozpisy hlasů v `JmenoviteData.astro`). Stránka, kterou telefon nestihne vykreslit, nepomůže čtenáři ani vyhledávači. Velikost ověřte po buildu: `ls -l dist/<sekce>/index.html`.

### 7.8 Styly

**Styly dávejte do `<style>` ve své stránce nebo komponentě. `styles/global.css` neměňte.** Astro je scopuje na danou stránku, takže se sekce navzájem nerozbijí. Používejte proměnné z `global.css` (`--ink`, `--ink-soft`, `--accent`, `--surface-2`, `--rule`, `--font-mono` …), ne vlastní barvy.
