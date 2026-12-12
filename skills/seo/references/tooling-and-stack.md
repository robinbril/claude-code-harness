# Tooling, MCP's en open-source SEO-stack

Kies altijd de lichtste, goedkoopste en meest deterministische route die de taak echt bewijst.

## 1. Beslisboom: welke tool pak je wanneer?

| Behoefte | Eerste keuze (gratis / direct beschikbaar) | Pay-as-you-go optie (geen duur abonnement) |
|---|---|---|
| Snelle HTTP/meta/canonical/robots/sitemap-check | `python3 scripts/seo_quickcheck.py <url> --check-hosts` | - |
| Gerenderde DOM, JS-schema, CLS/LCP-trace | `chrome-devtools` MCP (`lighthouse_audit`, `performance_start_trace`) of lokale Chrome Lighthouse | - |
| Google-posities, klikken, indexatie, dekking | Google Search Console (Domein-property via API, browser of `Searchata.com`) | - |
| Copilot / Bing AI-citaties | Bing Webmaster Tools (import uit GSC) + IndexNow | - |
| Organisch & AI-verkeer naar landingspagina's | GA4 (`analytics-mcp` read-only) + Cloudflare/Vercel analytics | - |
| Concurrent verkeer, backlinks & keyword-volume | Handmatige top-3 inspectie (`unmeasured` voor volume) | **OpenSEO** (`every-app/open-seo`, eigen DataForSEO-key) of **Treg** (`superdesigndev/treg`, `treg.to/rea-seo`) |
| Lokale concurrentie, Maps-rank, ads & reviews | Handmatige top-5 inventarisatie | **Treg Local Business API** (`treg.to/local-business`, pay-per-call) |
| AI-search / AEO multi-engine tracking | Vaste promptset (`geciteerd in k van n`) | **OpenAEO** (`wespreadjam/openaeo`), `graphed-inc/marketing-skills` (`ai-search`), of `every-app/seo-party-skills` (`rank-on-ai`) |
| Nieuwe statische marketing- of contentsite | Astro 5 + Cloudflare Pages / Vercel (eventueel `npm create stardrive@latest` als referentie, zonder `llms.txt`-hype) | - |

## 2. Hosting-, CMS- en DNS-aandachtspunten

- **Cloudflare & reverse proxies:** controleer na elke DNS- of WAF-wijziging de AI Crawler settings zodat zoekbots (`Googlebot`, `Bingbot`, `OAI-SearchBot`, `PerplexityBot`, `Claude-SearchBot`) geen `403` krijgen. Let bij hosted CMS-platformen (Webflow, Wix, Shopify) op of A/CNAME-records DNS-only moeten staan voor SSL-vernieuwing.
- **Dynamische aanbodfeeds (vacatures, producten, events):** voed `JobPosting` / `Product` / `Event` JSON-LD rechtstreeks uit de brondata en geef verlopen items een `404`/`410` of verwijder ze uit de feed zodat Google geen verlopen aanbod blijft tonen.
- **Domein-property bij migraties:** leg Google Search Console altijd aan als Domein-property (DNS TXT) zodat historische data en indexatiecijfers doorlopen bij een host-, CMS- of platformmigratie.
- **SSR/SSG boven client-side rendering:** publieke landings- en money pages horen hun titel, meta, canonical, hoofdtekst, interne links en JSON-LD in de ruwe HTML mee te sturen.

## 3. Open-source SEO-stack om optioneel te koppelen

- **OpenSEO (`github.com/every-app/open-seo`):** self-hosted SEO-app + MCP-server (`openseo.so/docs/mcp`) + 12 core skills (`npx skills add every-app/open-seo`), betaal alleen DataForSEO-gebruik.
- **SEO Party Skills (`github.com/every-app/seo-party-skills`):** 10 gerichte workflows op OpenSEO MCP (`reverse-engineer-seo`, `reverse-engineer-geo`, `money-pages`, `keyword-gap`, `free-tool`, `rank-on-ai`, `chatgpt-business-setup`, `competitor-strategy`, `customer-keywords`, `seo-manager-agent`).
- **Treg (`github.com/superdesigndev/treg`):** open-source pay-per-call MCP-router (0% markup) met `treg.to/rea-seo` en `treg.to/local-business`.
- **OpenAEO / Graphed (`github.com/wespreadjam/openaeo` & `github.com/graphed-inc/marketing-skills/tree/main/skills/ai-search`):** AEO-audits en multi-engine citatietracking.
- **Searchata (`https://searchata.com`):** directe GSC-connector voor Claude.
- **Veiligheidsregel voor externe SEO-repos:** controleer voor installatie altijd eerst met `skill-finder` op licentie en broncode (geen verborgen binaries/zips) en gebruik uitsluitend read-only credentials via omgevingsvariabelen.
