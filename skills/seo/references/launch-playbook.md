# Nieuw domein en lancering: Dag 1 t/m Week 8

Praktijkbewezen domeinlancering gefilterd op officiele Google/Bing-documentatie en deterministische verificatie.

## Dag 1: Technische basis (voor de eerste promotie)

1. **Enkele canonieke host.** Kies apex of `www`; `301`/`308` elke andere variant (http, andere host, trailing-slash drift) in exact een hop naar de canonieke URL. Verifieer met `python3 scripts/seo_quickcheck.py <url> --check-hosts`.
2. **Google Search Console als Domein-property.** Voeg de site toe via DNS TXT-record (niet als URL-prefix), zodat `http`, `https` en alle subdomeinen in een eigendom vallen. Laat het TXT-record permanent staan.
3. **Bing Webmaster Tools import.** Gebruik `Import from Search Console` (1 minuut). Bing's **AI Performance**-rapport toont wanneer Copilot en Bing AI-antwoorden je pagina's citeren en op welke zoekopdrachten.
4. **IndexNow opzetten (niet voor Google).** Genereer een sleutel van 8-128 tekens, host `/{key}.txt` op het domein en ping de IndexNow-API bij nieuwe/gewijzigde/verwijderde URL's (tot 10.000 URL's per POST; dekt Bing, Yandex, Seznam, Naver, Yep). Vervangt GSC/sitemap niet.
5. **Sitemaps per template + juiste `lastmod`.** Maak per paginatype een kind-sitemap onder een sitemap-index en dien elk kind in bij GSC. Zet `lastmod` alleen bij echte inhoudswijzigingen.
6. **Robots.txt + Cloudflare AI-bot check.** Sta `Googlebot`, `Bingbot`, `OAI-SearchBot`, `PerplexityBot` en `Claude-SearchBot` expliciet toe. Controleer Cloudflare-instellingen zodat een training-block geen zoekbots afsnijdt.
7. **Entiteitsschema op de homepage.** Zet `WebSite` (`name`, `alternateName`) + `Organization` (`logo`, `sameAs` naar GitHub, LinkedIn, X, YouTube en brancheprofielen) + crawlbaar favicon (`>= 48x48`).
8. **Live render + geen staging-noindex.** Verifieer met GSC `URL Inspection > Test live URL` (rendered HTML + screenshot) en vraag indexering aan voor eerst de homepage, daarna de kernpagina's (respecteer het dagquotum; herhaald aanvragen versnelt niet).
9. **Analytics + AI-kanaal.** Combineer GA4 met first-party analytics (Vercel/Cloudflare). Maak in GA4 een custom channel group `AI assistants` met Source-regex:
   `.*(chatgpt|openai|perplexity|copilot|gemini|claude).*`
   Zet dit kanaal **boven Referral** zodat AI-verkeer niet in Referral verdwijnt.

## Weken 1 t/m 8: Wat je wekelijks in Search Console meet

Ranktrackers lopen op nieuwe domeinen weken achter; GSC is de bron van waarheid. Archiveer GSC-data vanaf dag 1 (GSC bewaart 16 maanden).

1. **Week 1 (indexatie per template):** `Indexing > Pages`, gefilterd per kind-sitemap. Vergelijk ingediend vs. geindexeerd per template.
2. **Weken 1-2 (brand vs. non-brand split):** maak een eigen brand-regex onder `Performance > Search results > Query > Custom (regex)`:
   `merknaam|spelfout1|merk naam`
   Volg wekelijks *Matches regex* (brand) vs. *Doesn't match regex* (non-brand). Dit is het eerlijke antwoord op "ranken we of zoeken mensen alleen onze naam?".
3. **Weken 2-4 (vraag-queries voor H2's en gidsen):** filter Query op RE2-regex:
   - Engels: `^(who|what|why|how|when|where|is|can|does)\b`
   - Nederlands: `^(wie|wat|waarom|hoe|wanneer|waar|welke|kan|kun|is|kost|kosten)\b`
   Elke rij is een vraag waar Google je site al op testte -> direct input voor H2's of ondersteunende pagina's.
4. **Weken 3-6 (striking distance, pagina 2 en 3):** sorteer queries op vertoningen bij gemiddelde positie `11 - 30`. Verbeter eerst de bestaande pagina die hiervoor rankt voordat je nieuwe pagina's bouwt.
5. **Weken 4-8 (Generative AI report):** bekijk maandelijks klikken/vertoningen in GSC Generative AI (AI Overviews / AI Mode) naast Bing AI Performance en GA4 `AI assistants`.
6. **Stuur op 28-daagse trends**, niet op losse dagen. Nieuwe pagina's schommelen tijdens Google's testfase.

## Paginavolgorde: merk eerst, schaal laatst

1. **Stap 1: Kleine basissite (~5 pagina's).** Home, product/dienst, prijzen/werkwijze, over ons, en een pagina die het werkend bewijs toont. Titel homepage = merk + wat het is. Bouw niet verder tot de homepage geindexeerd is en merkvertoningen verschijnen.
2. **Stap 2: ~5 tot 10 commerciele money pages.** Koopintentie-zoekwoorden: `[categorie] voor [doelgroep]`, `[concurrent] alternatief`, `[x] vs [y]`, `[dienst] prijzen` of `[dienst] [regio]`. Bovenaan zichtbaar: wat het is, voor wie, wat het kost/oplevert, een CTA en onderlinge links.
3. **Stap 3: Long-tail pillar-gidsen.** Gebaseerd op de vraag-queries en positie 11-30 uit GSC. Elke gids linkt omhoog naar zijn money page met beschrijvende ankertekst; de money page linkt terug.
4. **Stap 4: Programmatic SEO alleen als laatste en met unieke data.** Een template, een eigen kind-sitemap, ingebakken interne links. Monitor het indexatiepercentage van die sitemap voor je uitbreidt. Geen dunne klonen (scaled content abuse).

## Distributie die merkzoekopdrachten opwekt (nieuw domein)

- Claim gelijkluidende profielen (GitHub, LinkedIn, X, YouTube, relevante branchegidsen) en zet ze in `sameAs` op de homepage.
- Deel op platforms waar de doelgroep al zit (Reddit niche-subs, Hacker News `Show HN`, Indie Hackers, LinkedIn, X) de volledige les, cijfers of demo met zichtbare merknaam zonder spam-link. Interesse leidt tot merkzoekopdrachten in Google en AI-vragen, precies het signaal dat nieuwe domeinen missen.
- **Cross-posting waarschuwing:** Google zegt dat een canonical op syndicatiepartners (Medium, dev.to, Hashnode) geen garantie is; LinkedIn Articles ondersteunen geen canonical. Publiceer altijd eerst op je eigen domein, wacht op indexatie, en schrijf bij voorkeur een kortere aparte invalshoek op externe platforms.
- **SaaS-autoriteitshack:** publiceer voor een eigen SaaS-product of developer-tool een publieke agent-skill op `skills.sh` en een remote MCP in agent-marketplaces voor legitieme vermeldingen en dofollow-links.

## De 7 kerncijfers om bij te houden

1. Brand vs. non-brand klikken en vertoningen (wekelijks, GSC)
2. Geindexeerd vs. ingediend per kind-sitemap (GSC)
3. Aantal queries op positie 11-30 en hoeveel naar top 10 schuiven (GSC)
4. Klikken uit GSC Generative AI report (maandelijks)
5. GA4 `AI assistants`-kanaal + first-party sessies
6. Bing Webmaster Tools AI Performance (geciteerde pagina's)
7. Echte leads, aanvragen of aanmeldingen uit organisch verkeer (nooit CTR verwarren met conversie)
