# AI Search, AEO en GEO (eerlijk en meetbaar)

Doel: zichtbaar en juist geciteerd worden in Google AI Overviews / AI Mode, ChatGPT, Perplexity, Claude, Gemini en Bing Copilot, zonder mee te gaan in onbewezen SEO-hype.

## 1. Wat bewezen wel en niet werkt

| Aanpak | Status | Bron / nuance |
|---|---|---|
| Geindexeerd + snippet-geschikt zijn op klassieke SEO-basis | **Wel (verplicht)** | Google AI features docs: geen aparte "AI-herschrijving" of chunking nodig |
| Non-commodity content (eigen data, proces, voorbeelden, tarieven, antwoorden) | **Wel** | Google AI optimisation guide (mei 2026) |
| Zoekbots toelaten in `robots.txt` en Cloudflare (`OAI-SearchBot`, `PerplexityBot`, `Claude-SearchBot`, `Googlebot`, `Bingbot`) | **Wel (verplicht)** | Zonder toegang kunnen answer-engines je pagina niet live ophalen |
| Entiteit eenduidig vastleggen (`WebSite`, `Organization` + `sameAs`, consistente profielen) | **Wel** | Koppelt merknaam, domein en profielen tot een herkenbare entiteit |
| Echte merkvermeldingen op sites die AI-antwoorden citeren (Reddit, branchegidsen, vergelijkers, GitHub, marketplaces) | **Sterke correlatie** | Ahrefs-studie (75.000 merken, r = 0,664): correlatie, geen reden voor spam |
| `llms.txt` toevoegen voor rankings/citaties | **Geen hefboom** | Google gebruikt het niet; SE Ranking-studie (~300k domeinen) vond geen lift |
| JSON-LD schema toevoegen voor AI-citaties | **Geen hefboom** | Ahrefs gecontroleerde test (1.885 pagina's): geen aantoonbare citatielift (wel gebruiken voor ondersteunde Google rich results) |
| Verborgen AI-instructies / prompt-injectie op pagina's | **Verboden** | Valt expliciet onder Google's spam-beleid (mei 2026) |

## 2. Eerlijk meten (geen nepscores)

Er bestaat geen officiele API die exact vertelt hoe vaak ChatGPT of Perplexity je noemt. Meet daarom op drie complementaire manieren:

1. **First-party bronnen (gratis, altijd eerst):**
   - **Bing Webmaster Tools > AI Performance:** toont welke pagina's Copilot en Bing AI-antwoorden citeren en op welke queries.
   - **Google Search Console > Generative AI report:** toont impressies/klikken uit AI Overviews en AI Mode (verschijnt zodra er voldoende volume is).
   - **GA4 custom channel `AI assistants`:** Source regex `.*(chatgpt|openai|perplexity|copilot|gemini|claude).*` boven `Referral`.
2. **Gecontroleerde prompt-sampling:**
   - Stel een vaste promptset op van 15-30 echte koop- en vergelijkingsvragen (niet tussentijds aanpassen, anders breekt de trend).
   - Draai per prompt meerdere samples op de doel-engines (ChatGPT, Claude, Gemini, Perplexity) en bewaar de ruwe antwoorden en geciteerde URL's.
   - Rapporteer altijd als: **`geciteerd in k van n samples (engine, datum, methode: web-app vs API)`**. Zonder samples is de status altijd `unmeasured`.
3. **Citation-gap analyse (welke bronnen citeren AI's wel?):**
   - Verzamel de URL's die ChatGPT/Perplexity/AI Overviews wel citeren op jouw koopvragen (vergelijkingsartikelen, directories, Reddit-threads, branchepagina's, concurrenten).
   - Check op feitelijke fouten of verouderde prijzen/gegevens over jouw merk in die bronnen en spoor de bronpagina op.
   - Stel concrete, eerlijke verbeteracties of outreach-concepten op (mens verstuurt).

## 3. Open-source tools en SaaS-tactieken

- **OpenAEO / Graphed `ai-search`** (`github.com/graphed-inc/marketing-skills/tree/main/skills/ai-search` en `wespreadjam/openaeo`): open-source AEO-skill voor multi-engine tracking, sentiment/feiten-check, citation-gap en GA4/GSC-koppeling.
- **OpenSEO party-skills** (`every-app/seo-party-skills`): `rank-on-ai`, `reverse-engineer-geo`, `chatgpt-business-setup`.
- **Treg Reverse-Engineer SEO** (`treg.to/rea-seo`): brengt voor elk concurrent-domein naast Google-verkeer en backlinks ook AEO-vermeldingen in kaart.
- **SaaS- en developer-zichtbaarheid:** verhoog zowel entiteitsautoriteit als AI-vindbaarheid door een publieke agent-skill op `skills.sh` en een remote MCP-server in agent-marketplaces te publiceren, plus technische documentatie met voorbeelden op het eigen domein.
