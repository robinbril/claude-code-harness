# Audit en diagnose (`find_the_break`)

Werk altijd van boven naar beneden door de vijf lagen. Los eerst blokkades in `crawl` en `index` op voordat je aan content of links sleutelt.

## Laag 1: Crawl (kan de bot bij de echte pagina?)

1. **Eenduidige canonieke host (1 hop).** Kies apex (`https://example.com`) of `www`, nooit beide. Test alle vier varianten met `python3 scripts/seo_quickcheck.py <url> --check-hosts` of `curl -sI`. Eis exact een `301`/`308` rechtstreeks naar de eind-URL gevolgd door `200`. Ketens van 2-3 hops en dubbele `200`-hosts zijn de meest voorkomende nieuwbouwfouten.
2. **Robots.txt en AI-search bots.**
   - Laat alle te indexeren pagina's open en vermeld de sitemap-index op een `Sitemap:`-regel.
   - Gebruik `robots.txt` nooit om een pagina uit de index te halen: Google moet de pagina kunnen crawlen om `noindex` te lezen.
   - **Cloudflare-valkuil:** controleer Cloudflare AI Crawler settings. Het blokkeren van "Training" kan in sommige profielen multi-purpose bots (`Googlebot`, `Bingbot`) raken. Laat zoek-bots expliciet toe (`Googlebot`, `Bingbot`, `OAI-SearchBot`, `PerplexityBot`, `Claude-SearchBot`); beslis apart over trainingsbots (`GPTBot`, `ClaudeBot`, `Google-Extended`). `Google-Extended` stuurt geen AI Overviews of AI Mode aan; dat zit in Search Console.
3. **Echte `<a href>`-links.** Google volgt geen `onclick`-buttons of JS-only navigatie. Kernpagina's horen binnen 3 klikken vanaf de homepage te liggen zonder weespagina's (orphan pages).
4. **Crawl budget & serverlogs.** Check in GSC onder `Settings > Crawl stats` (en serverlogs) of `Googlebot` belangrijke templates raakt in plaats van parameters, 404's of profiel-/systeemroutes.

## Laag 2: Index (zet Google de juiste URL in de index?)

1. **Accidental noindex & statuscodes.** Check `X-Robots-Tag`-headers en `<meta name="robots">` op elke template. Gebruik echte `404`/`410`-statuscodes voor verwijderde pagina's (geen soft-404's die `200` teruggeven).
2. **Canonical-driehoek.** Op elke indexeerbare pagina moeten drie strings exact gelijk zijn:
   - `<link rel="canonical">` (absoluut, `https`, zelf-verwijzend, zonder parameters)
   - De URL in de XML-sitemap
   - De interne links op de site
   Nooit twee canonical-tags, en nooit een JS-canonical die afwijkt van de bron-HTML.
3. **Sitemaps per template.** Splits grote of gemengde sites in kind-sitemaps per template (bijv. pagina's, producten, kennisbank, locaties) onder een sitemap-index en dien elk kind in bij GSC. Zo zie je per template het indexatiepercentage in `Indexing > Pages`.
   - `priority` en `changefreq` worden genegeerd.
   - Zet `lastmod` alleen als de pagina inhoudelijk verandert (niet bij elke deploy op vandaag stempelen).
4. **GSC-uitsluitingen juist lezen.**
   - *Discovered - currently not indexed*: Google kent de URL maar crawlde hem nog niet -> wacht + versterk interne links.
   - *Crawled - currently not indexed*: Google crawlde hem maar weigerde -> kwaliteits-, thin-content- of duplicatiesignaal op die template.
5. **Ruwe HTML vs. gerenderde DOM.**
   - `curl` en `seo_quickcheck.py` zien geen client-side JS-content of JS-geinjecteerde JSON-LD.
   - Vergelijk altijd bron-HTML met gerenderde DOM via browser-devtools of GSC `URL Inspection > Test live URL > View tested page`. Als kerninhoud, prijzen, links of schema alleen client-side ontstaan, geef prioriteit aan SSR of statische rendering.

## Laag 3: Techniek, Performance (CWV) en Structured Data

1. **Core Web Vitals pasdrempels (75e percentiel velddata):**
   - `LCP <= 2.5 s`
   - `INP <= 200 ms` (gebruik nooit verouderde FID)
   - `CLS <= 0.1`
   Alle drie moeten slagen; jaag daarna geen 100/100 na puur voor SEO.
2. **Meten zonder Google-quota:**
   - Publieke PageSpeed Insights API zonder key geeft vaak `429`.
   - Meet lab-performance in lokale echte Chrome via browser-devtools (`emulate` mobiel -> `lighthouse_audit` + `performance_start_trace` -> `performance_analyze_insight`) of lokale Lighthouse CLI.
   - Onderscheid altijd labdata (gesimuleerde mobiel) van velddata (CrUX / GSC CWV).
3. **On-page basishygiene.**
   - Unieke `<title>` (~50-60 tekens) en `<meta name="description">` (~120-155 tekens) per pagina; pas op dat parsers geen SVG `<title>` als paginatitel tellen.
   - Een beschrijvende `H1` met zoekintentie, logische `H2`/`H3`-hierarchie, `html lang` gelijk aan paginataal, en `hreflang` alleen bij echte vertaalde pagina's met wederkerige + zelf-verwijzende tags en `x-default`.
4. **Structured data (JSON-LD) die wel telt.**
   - Gebruik alleen types die nog rich results of entiteitskoppeling leveren: `WebSite` (met `name` en `alternateName` voor sitenaam), `Organization` (met `logo` en `sameAs`), `LocalBusiness` (met exacte bedrijfsgegevens), `BreadcrumbList`, `Article`/`BlogPosting`, `Product`, `SoftwareApplication`, `JobPosting`.
   - Voeg geen `FAQPage` of `HowTo` JSON-LD toe (uitgefaseerd door Google); zichtbare FAQ-tekst voor bezoekers is wel prima.
   - Valideer gerenderde JSON-LD in browser of Google Rich Results Test.

## Snelle audit-commando's

```bash
# 1. Snelle HTTP-bronmeting (host redirects, headers, meta, canonical, H1, schema, robots, sitemap)
python3 scripts/seo_quickcheck.py https://example.com --check-hosts

# 2. JSON-output voor gestructureerde verwerking
python3 scripts/seo_quickcheck.py https://example.com --check-hosts --json
```
