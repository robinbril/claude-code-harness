# Concurrenten reverse-engineeren en contentstrategie

Gebaseerd op evidence-first restraint (`facts.json`-grounding), reverse-engineering van verkeersdragers en commerciele money pages.

## 1. Reverse-engineer een concurrent (80/20-methode)

Veel sites halen het grootste deel van hun organische verkeer uit een handvol paginatypes of 2-5 toppagina's. Breng per concurrent (3-6 echte rivalen die hetzelfde verkopen aan dezelfde koper) in kaart:

1. **Verkeersdragers:** welke paginatypes trekken de meeste klikken (money pages, vergelijkingspagina's, gratis rekentools, kennisbank, product- of locatiepagina's)?
2. **Commerciele zoekpatronen:** welke patronen winnen op pagina 1 (`[categorie] voor [doelgroep]`, `[concurrent] alternatief`, `[x] vs [y]`, `[dienst] kosten/tarieven`, `[dienst] [plaats]`)?
3. **Link-magneten:** welke pagina's trekken echte verwijzende domeinen aan (originele data, calculators, templates, open-source tools, benchmark- of marktrapporten)?
4. **Inhoudelijke gaten (content gaps):** welke vragen, prijzen, praktijkvoorbeelden of bewijsstukken ontbreken op de top-3 resultaten die het eigen team wel uit eerste hand kan leveren?

Gebruik hiervoor bij voorkeur GSC (eigen data) + DataForSEO / OpenSEO MCP / `treg.to/rea-seo` voor concurrent-pagina's en backlinks. Zonder betaalde API: bekijk sitemap + top-pagina's van 3 concurrenten rechtstreeks en markeer zoekvolumes als `unmeasured`.

## 2. Een zoekintentie = een primaire URL (anti-kannibalisatie)

Voorkom dat blogs en landingspagina's met elkaar concurreren op hetzelfde zoekwoord:

| Situatie | Actie |
|---|---|
| Primaire money page ontbreekt | Bouw eerst de money page; schrijf geen ondersteunende blog voor die intentie |
| Money page bestaat, buiten top 20 | Versterk title/meta/H1, uniek praktijkbewijs, eigen data, interne links vanaf home/hubs |
| Money page staat op positie 11-20 (striking distance) | Geen nieuwe pagina maken; vergelijk met top 3, voeg missende deelvragen toe, scherp title/meta aan voor CTR, voeg 2-4 interne links toe |
| Money page staat op positie 6-10 | Gerichte micro-optimalisatie (intro, CTA, bewijs, citaties/links); geen grote herschrijving |
| Blog rankt in plaats van money page | Link bovenaan de blog naar de money page, buig blog om naar ondersteunende vraagintentie |
| Meerdere pagina's op dezelfde intentie | Kies een winnaar op basis van GSC-data over vergelijkbare perioden, consolideer en zet een 301-redirect (pas na menselijk akkoord) |

## 3. Paginatypes met hoogste commerciele rendement

1. **Money pages (kern- en koopintentie):** zeggen in het eerste scherm wat het is, voor wie, prijs/voorwaarden of doorlooptijd, concreet bewijs (echte cases, cijfers, keurmerken) en een duidelijke CTA.
2. **Vergelijkings- en alternatiefpagina's (SaaS / B2B):** `[concurrent] alternatief`, `[x] vs [y]`, `[categorie] voor [segment]`. Eerlijke feitenmatrix, geen verzonnen nadelen van concurrenten.
3. **Gratis interactieve mini-tool (`free-tool` patroon):** als een berekening of check zoekvraag heeft met haalbare concurrentie (bijv. kosten-calculator, ROI-check, checklist-generator), levert een echte bruikbare tool zowel directe rankings als natuurlijke backlinks op.
4. **Content refresh gaat voor nieuwe content:** pagina's met dalende klikken in GSC (28d vs vorige 28d of YoY) of positie 11-30 leveren sneller rendement dan nog een nieuwe blogpost.

## 4. Kwaliteitspoort en rem op massaproductie

- **Non-commodity content:** elk stuk bevat feiten die niet generiek op internet staan (eigen proces, echte voorbeelden, broncijfers, praktijkdata). Geen lege AI-samenvattingen.
- **Ground truth (`facts.json` / `brand.md`):** elk telefoonnummer, adres, prijs, tarief, openingstijd of registratienummer komt aantoonbaar uit het bronbestand. Onbekende feiten worden `[INVULLEN: ...]` en nooit verzonnen.
- **Rem:** standaard maximaal 1 nieuwe pagina per week per site. Kwaliteit en indexatie winnen van volume.
- **Geen woordenaantal-doelen:** schrijf zo lang als de zoekintentie vereist en niet langer.
- **Stijl:** gebruik `humanizer` voor natuurlijke Nederlandse tekst. Geen em-dashes, geen AI-staccato, geen medische of juridische claims zonder vakreview.
- **Interne links op dag van publicatie:** minimaal 2-4 relevante interne links met beschrijvende ankertekst vanaf bestaande pagina's naar de nieuwe pagina, en links terug naar de money page.

## 5. Backlinks en outreach (schoon en duurzaam)

- **Wel:** originele bronpagina's/tools, brancheverenigingen, echte partners/leveranciers, vakpers, en voor SaaS-producten vermelding op relevante marketplaces (`skills.sh`, MCP-directories, integratiepagina's).
- **Nooit:** linkkoop op schaal, PBN's, expired-domain trucs, parasite-content of geautomatiseerde spam-inschrijvingen op massadirectories.
- **Draft-only:** schrijf outreach-mails en gastbijdrage-concepten lokaal; een mens controleert en verstuurt.
