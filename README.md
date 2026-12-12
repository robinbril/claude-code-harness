<p align="center"><img src="assets/banner.svg" alt="Dev Harness voor Claude Code: werkregels, skills, hooks en poort" width="100%"></p>

<p align="center">
<img src="https://img.shields.io/badge/versie-2.1.0-5B50E6" alt="versie 2.1.0">
<img src="https://img.shields.io/badge/skills-55-111827" alt="55 skills">
<img src="https://img.shields.io/badge/hooks-4%20%2B%204%20optioneel-111827" alt="4 kern-hooks + 4 optioneel">
<img src="https://img.shields.io/badge/harnassen-Claude%20%7C%20Codex%20%7C%20Antigravity-111827" alt="Claude Code, Codex en Antigravity">
<img src="https://img.shields.io/badge/licentie-MIT-2ea44f" alt="licentie MIT">
<a href="https://github.com/robinbril/claude-code-harness/actions/workflows/ci.yml"><img src="https://github.com/robinbril/claude-code-harness/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
</p>

<p align="center"><b>Van prompt tot bewezen resultaat, over alle agent-harnassen.</b><br>Een complete Agent Engineering Suite: lichte werkregels (<= 6 KB) met 1 bron voor Claude Code, Codex en Antigravity, 55 gecureerde skills met 100% negatieve grenzen, persistent geheugen + Obsidian LLM-wiki, deterministische hooks, <code>worktree-care</code> en de <code>poort</code> quality gate.</p>

## Het probleem

AI-coding agents falen voorspelbaar, en altijd op dezelfde vier manieren:

| Faalwijze | Wat er gebeurt | Wat deze harness doet |
|---|---|---|
| **Stille aannames** | De agent kiest een interpretatie en bouwt erop door zonder te checken | Aannames worden benoemd; bij echte twijfel vraagt Claude eerst |
| **Overengineering** | Abstracties, opties en lagen waar niemand om vroeg | De simpelste oplossing die de eis volledig haalt, niets speculatiefs |
| **Scope-drift** | Ongevraagde wijzigingen naast de taak maken elke diff onreviewbaar | Chirurgische wijzigingen: elke regel is herleidbaar naar het verzoek |
| **Onbewezen "klaar"** | Succes geclaimd zonder dat er iets gedraaid is | Een klaar-claim na een wijziging vraagt `VERIFIED:` met een geslaagde check daarna, of een eerlijke `UNVERIFIED:`; een hook blokkeert al het andere |

## Wat je krijgt (de 6 pijlers van v2.1.0)

| Pijler | Inhoud | Wat het afdwingt |
|---|---|---|
| **1. Werkregels + Sync** | `guidelines/CLAUDE.md`, `guidelines/AGENTS.md`, `guidelines/SOUL.md`, `docs/philosophy.md`, `tools/multi-harness-sync/` | Alle root-contracten <= 6 KB, gegenereerd uit 1 bron voor Claude Code, Codex en Antigravity zonder drift |
| **2. 55 skills** | `skills/` + `guidelines/core-skills.txt` (25 kern-skills) | Beproefde methodes met 100% negatieve grenzen (`Niet gebruiken bij:`), Auto-Goal, Codex native Pause/Play Goals, `superaudit`, `humanizer`, `seo`, `pqc-audit`/`pqc-fix` en autonome loops |
| **3. Persistent geheugen + Obsidian Wiki** | `modules/memory/` (`infinite-agent-memory` + graph + admission filter) en `skills/wiki/` + `modules/memory/obsidian/SCHEMA.md` | Sessie-overstijgend geheugen met `PROJECT_INDEX.json` code-query, `[[wikilinks]]`, `ingest/query/lint` en een Obsidian-klare kennisbank (`~/wiki/`) |
| **4. Hooks (4 kern + 4 optioneel)** | `hooks/` (incl. `worktree-care`) en `hooks/optional/` | Deterministische bewaking buiten het model om: secrets blokkeren, `VERIFIED:` afdwingen, schijf beschermen tegen volle werkbomen, plus optionele anti-slop, watermark-strip, render-audit en outbound-voice guards |
| **5. poort + worktree-care** | `tools/poort/` (v0.4.2) en `tools/worktree-care/` | Quality gate per commit en push, pre-push CI-pariteit, commit-gebonden PR-bewijs en veilig opruimen van stille agent-werkbomen |
| **6. Harness-optimalisatie** | `tools/harness-guard/`, `tools/ablation/`, `tools/ui-render-guard/` | Context-budgetten, MCP-hygiene, geblindeerde A/B/C-ablatie-scorecards en zero-backend Chromium UI-render-bewijs |

<img src="assets/zo-werkt-het.svg" alt="Prompt, werkregels, skill, hooks, bewijs" width="100%">

## Installeren

**Als plugin** (Claude Code 2.1.275 of nieuwer):

```
/plugin install dev-harness --marketplace robinbril/claude-code-harness
```

**Of met het multi-harness profiel-installatiescript:**

```bash
git clone https://github.com/robinbril/claude-code-harness.git
cd claude-code-harness

# Standaard: alle 55 skills + CLAUDE.md + kern-hooks in ~/.claude
bash install.sh

# Aanbevolen licht profiel: 25 kern-skills (binnen contextbudget) + Obsidian wiki/memory
bash install.sh --core --with-memory

# Volledige multi-harness suite: Claude Code + Codex + Antigravity + SOUL + optionele hooks
bash install.sh --core --with-memory --with-soul --with-optional-hooks --codex --antigravity
```

Windows: `powershell -ExecutionPolicy Bypass -File .\install.ps1`. Elk script maakt eerst een timestamped back-up van wat het vervangt. Herstart je agent-harness daarna.

| Vlag | Effect |
|---|---|
| `--core` | Installeert alleen de 25 dagelijkse kern-skills uit `guidelines/core-skills.txt` zodat frontmatter onder het contextbudget blijft |
| `--all` | Installeert alle 55 skills (standaard) |
| `--with-memory` | Maakt `~/wiki/` aan met `SCHEMA.md` en `index.md` voor Obsidian + LLM-wiki; `modules/memory/install.sh` activeert de session-capture hooks |
| `--with-soul` | Plaatst het optionele Staff Engineer operating contract (`guidelines/SOUL.md`) |
| `--with-optional-hooks` | Plaatst de 4 extra guards uit `hooks/optional/` (`anti-slop-guard`, `watermark-strip`, `stop-render-audit`, `outbound-voice`) |
| `--codex` | Plaatst `guidelines/AGENTS.md` en skills ook in `~/.codex/` |
| `--antigravity` | Plaatst `guidelines/AGENTS.md` naar `~/.gemini/GEMINI.md` en skills in `~/.agents/skills/` |

## Uitgelicht: `/rea`

**Reverse engineering met bewijs.** `/rea` laat Claude een website, applicatie, JavaScript-bundel of binary ontleden met [REA](https://github.com/morluto/rea) van morluto (MIT). Het resultaat is een dossier met herleidbare bevindingen en een reconstructie-blauwdruk, geen giswerk.

<img src="assets/rea.svg" alt="Doel, inventaris, bewijs, blauwdruk" width="100%">

| Input | Output |
|---|---|
| `/rea https://voorbeeld.nl` | Alle publieke routes, design-tokens, fonts, assets, responsive regels, motion en formulierlogica, met expliciete gaten |
| `/rea ./MijnApp.app` of een Electron-app | Statisch gereconstrueerde applicatiestructuur en een diff tussen versies |
| `/rea firmware.bin` of een APK | Native en Android-analyse: decompilatie, resources, call-tracing |

- **Zero-install.** Draait REA 6.4.0 via `npx`; alleen Node.js en npm nodig.
- **Evidence-first.** Elke bevinding met URL, SHA-256 en Evidence ID. Waargenomen, afgeleid en onbekend blijven strikt gescheiden.
- **Veilig.** Verstuurt nooit formulieren of berichten om gedrag te testen.
- **Sneller als MCP-server**, zie [MCP-servers](#mcp-servers).

## Werkregels

`guidelines/CLAUDE.md`, tien secties:

1. **Think before coding.** Aannames benoemen, afwegingen zichtbaar maken, bij twijfel vragen.
2. **Simplicity first.** De minimale code die het probleem volledig oplost.
3. **Surgical changes.** Alleen aanraken wat de taak vraagt.
4. **Goal-driven execution.** Elke taak wordt een toetsbaar succescriterium.
5. **Verify before "done".** `VERIFIED:` met echte output, of eerlijk `UNVERIFIED:`.
6. **Look it up.** Identifiers, call-sites en conventies lezen voor je typt.
7. **Structure.** Bestanden 200 tot 400 regels, 800 als harde grens; per feature groeperen.
8. **Model routing.** Opus voor oordeel, Sonnet voor bouwwerk, Haiku voor zoeken en logs.
9. **Before irreversible steps.** Eerst `BLAST RADIUS`; nooit autonoom committen of pushen.
10. **Compacting.** Wat bewaard blijft bij samenvatten, en wat niet.

## Hoe je ziet dat het werkt

- Claude stelt een gerichte vraag waar het eerder zou gokken.
- Diffs worden kleiner en raken alleen wat gevraagd is.
- Elke klaar-melding eindigt met een `VERIFIED:`-regel: welk commando, welke output.
- Een commit met een API-key wordt geblokkeerd voordat hij in de geschiedenis staat.

**Trade-off:** de regels kiezen voor zorgvuldigheid boven snelheid. Voor triviale taken gebruikt Claude eigen oordeel; voor alles wat in productie belandt, wint discipline.

## Skills

Elke skill activeert automatisch op zijn onderwerp, of roep hem aan met `/naam` (via de plugin: `/dev-harness:naam`).

### Methodiek en beslissen

| Skill | Waarvoor |
|---|---|
| `rea` | Reverse engineering van sites, apps, bundels en binaries, met bewijsketen |
| `skill-finder` | Eerst checken of een skill al bestaat, hier of upstream, voor je iets bouwt |
| `systematic-debugging` | Root cause in vier fasen: reproduceren, isoleren, fixen, verifiëren |
| `council` | Zware, moeilijk omkeerbare beslissingen via onafhankelijke adviseurs, blinde peer-review en synthese |
| `batch-grill-me` | Een plan doorvragen tot elke beslissing genomen is, alle open vragen per ronde tegelijk |
| `projectstructuur` | Repo-indeling ontwerpen, veilig herstructureren en bewaken |
| `wiki` | Persistent LLM-wiki en Obsidian-kennisbank (`~/wiki/`): bronnen verwerken (`ingest`), bevragen (`query`) en op links/gezondheid controleren (`lint`) |

### Kwaliteit en git

| Skill | Waarvoor |
|---|---|
| `superaudit` | Eén georkestreerde audit van een PR, branch of map: bugs, security, tests en wildgroei. Elke vondst krijgt een verse tegenlezer, elk bestand een status. `--fix` repareert daarna, eerst met een rode test. Werkt in Claude Code en Codex; vereist `python3` en `git` |
| `find-bugs` | Bugs, security-gaten en kwaliteitsproblemen in de branch-diff |
| `code-audit` | Volledige codereview: open-code-review bepaalt dekking en regels, Claude reviewt. Vereist `ocr` (`npm install -g @alibaba-group/open-code-review`) |
| `commit-discipline` | Geen commit-spam: werk verzamelen, op signaal drie tot zeven thematische commits |
| `repo-hygiene` | Read-only audit: branch-drift, dode branches, merge-conflicten, open PR's, falende Actions |
| `render-proof` | Headless render naar PNG om een UI-claim visueel te bewijzen |
| `pqc-audit` | Read-only post-quantum-audit: cryptografische inventaris (CBOM), risico per vondst, `findings.json` plus HTML-rapport |
| `pre-pr-gates` | Harde PR-gates: ghost versions, geslikte DB-fouten, ontbrekende tenant-isolatietests, verouderde PR-tekst |

### Autonome loops

<img src="assets/loops.svg" alt="Verkennen, plannen, bouwen, polijsten, fixen, eindcheck" width="100%">

`keten-loop` rijgt de loops aan elkaar; elke loop werkt ook standalone.

| Skill | Waarvoor |
|---|---|
| `/goal` | Geef een uitkomst; de sessie werkt er zelfstandig naartoe, met bewijs per stap |
| `supergoal` | Grote taken in fasen, elke fase gegated door een onafhankelijke evaluator |
| `keten-loop` | End-to-end: verkennen, plannen, bouwen, polijsten, fixen, eindcheck |
| `bouw-loop` | Een feature of backlog story voor story bouwen |
| `polijst-loop` | Itereren tegen een rubric tot de score plateaut |
| `fix-loop` | Een falend commando groen krijgen zonder tests aan te passen |
| `speur-loop` | Bug-hunting in rondes tot er niets nieuws meer bijkomt |
| `dicht-loop` | Security-gaten dichten zonder gedragswijziging: e2e-baseline, speur-loop, fix-loop per vondst, find-bugs op de diff |
| `pqc-fix` | Fixt de vondsten uit `pqc-audit` fase voor fase, rode test eerst, en opent een PR. Nooit merge, deploy of live sleutelrotatie |
| `waak-loop` | Wachten op externe state (CI, deploy, DNS) en bij verandering handelen |
| `createloopprompt` | Een taak omzetten in een begrensde loop-prompt voor Claude Code, Codex of Cursor |

### Frontend-design

| Skill | Waarvoor |
|---|---|
| `design-taste-frontend` | Anti-slop: audit-first, een eigen design-systeem per brief |
| `redesign-existing-projects` | Een bestaand product opwaarderen zonder functionaliteit te breken |
| `emil-design-eng` | UI-polish, animatiekeuzes en de onzichtbare details |
| `make-interfaces-feel-better` | Schaduw, typografie en micro-interacties die een interface af maken |
| `ux-heuristics` | Usability-audit volgens Nielsen, Krug en cognitive walkthrough |
| `frontend-gotchas` | Terugkerende frontend-valkuilen voor ze in je code belanden |
| `fixing-accessibility` | Toegankelijkheid auditen en fixen: ARIA, toetsenbord, focus, contrast |
| `transitions-dev` | Productieklare CSS-transities voor dropdowns, modals, toasts en tabs |

### Motion design, door Emil Kowalski

| Skill | Waarvoor |
|---|---|
| `animate` | Een animatie vanaf nul in de volgorde die bepaalt of hij goed voelt: noodzaak, doel, tool, curve, duur |
| `animate-expo` | Hetzelfde voor React Native en Expo: threads, springs, gesture-overdracht |
| `animation-vocabulary` | Een vage omschrijving van beweging vertalen naar de juiste term |
| `apple-design` | Apple's fysieke, vloeiende interactiemodel vertaald naar het web |
| `ask-sonner` | Sonner, de React-toastbibliotheek: setup, promise-toasts, styling |
| `find-animation-opportunities` | Waar beweging iets toevoegt, en waar niet, met exacte waarden |
| `improve-animations` | Audit van alle animatiecode, met geprioriteerde uitvoerplannen |
| `review-animations` | Animatiecode keuren tegen een hoge vakmanschapslat |
| `mobile-native` | Een web-app native laten voelen op mobiel: tap-states, viewport, inputs |
| `pick-ui-library` | De juiste UI-bibliotheek uit een gecureerde lijst (alleen op verzoek) |
| `prototype` | Meerdere echt verschillende varianten achter een switcher, de beste wint (alleen op verzoek) |

### End-to-end testen

| Skill | Waarvoor |
|---|---|
| `e2e` | Agentische end-to-end-tests voor web en mobiel met [e2e](https://github.com/tester-army/e2e) |
| `e2e-rules` | Huisregels: wanneer e2e draait, adviseert of wordt overgeslagen (PR-grootte en drukte), naamgeving, config, definition of done |

### Documenten en visuals

| Skill | Waarvoor |
|---|---|
| `office-docs` | PowerPoint, Excel en Word programmatisch genereren |
| `brandkit` | Merkidentiteit en brand-guidelines-boards |
| `data-visualization` | Het juiste charttype vanuit de relatie in je data |
| `powerbi` | Power BI-stijl rapporten en dashboards in een eigen Vue-app, met ECharts of pure SVG |
| `diagram-design` | Architectuur-, flow- en procesdiagrammen als HTML/SVG |
| `readme` | README en repo-omschrijving die in tien seconden overtuigen: verhaallijn, eigen SVG-visuals voor licht en donker, gerenderd met GitHub's eigen engine. Deze pagina is ermee gebouwd |

### Schrijven

| Skill | Waarvoor |
|---|---|
| `humanizer` | Nederlandse tekst die minder naar AI klinkt, gemeten tegen echte menselijke tekst en je eigen lokale corpus |

### SEO en vindbaarheid

| Skill | Waarvoor |
|---|---|
| `seo` | Evidence-based SEO, local SEO en AI-search (AEO/GEO) met deterministische HTTP-quickcheck (`scripts/seo_quickcheck.py`), dag-1 lanceerplaybook, concurrent-analyse en eerlijke AI-citatietracking |

## Commando's

| Commando | Wat |
|---|---|
| `/rea <doel>` | Reverse engineering met bewijsdossier en reconstructie-blauwdruk |
| `/seo <url of vraag>` | Evidence-based SEO-, local-SEO- of AEO/GEO-audit en actieplan met live HTTP-check |
| `/readme` | README en repo-omschrijving bouwen of herontwerpen, inclusief visuals |
| `/goal <uitkomst>` | Autonoom naar een uitkomst; `ga door` hervat een lopende run |
| `/supergoal` | Zwaarste variant: gefaseerd plan, onafhankelijke evaluator per fase |
| `/keten-loop` | Token-zuinige keten van verkennen tot eindcheck |
| `/batch-grill-me` | Doorvragen tot elke beslissing in een plan genomen is |
| `/council` | Meerdere adviseurs, blinde peer-review, een synthese |
| `/superaudit <PR, branch of map>` | Volledige audit met tegenspraak en een advies: mergen of niet |
| `/find-bugs` | Bugs en security-gaten in je branch-diff |
| `/code-audit` | Volledige codereview met dekking tegen de hele git-inventaris |
| `/repo-hygiene` | Repo-gezondheid zonder iets te wijzigen |
| `/pqc-audit` | Post-quantum-inventaris en fixplan, zonder iets te wijzigen |
| `/pqc-fix` | De PQC-vondsten autonoom fixen tot een PR met bewijs |
| `/pre-pr-gates` | Alle gates lopen voor `gh pr create` |

## Hooks

Deterministische scripts die op vaste momenten in Claude Code meedraaien, onafhankelijk van wat het model besluit. Vereisen Node.js.

| Hook | Moment | Effect |
|---|---|---|
| `guidelines` | `SessionStart` (plugin) | Laadt `guidelines/CLAUDE.md` als context, omdat een plugin geen eigen `CLAUDE.md` kan meeleveren |
| `commit-guard` | `PreToolUse` op `git commit` | Blokkeert secrets, API-keys en temp-bestanden (`.env`, `*.tmp`, `*.bak`); waarschuwt bij e-mailadressen. Eigen patronen via `.harness-blocklist` |
| `verified-claim-guard` | `Stop` | Blokkeert een klaar-claim na een muterende beurt zonder echte tool-observatie; `UNVERIFIED:` mag altijd |
| `worktree-care` | `PreToolUse`, `PostToolUse`, `SubagentStop`, `SessionEnd` | Weigert builds, installaties, testruns en nieuwe werkbomen als de schijf bijna vol is. Ruimt zelf op zodra je `autoSweep` aanzet |

Optionele guards onder [`hooks/optional/`](hooks/optional/README.md) (fail-open, te activeren via `--with-optional-hooks`): `anti-slop-guard.js`, `watermark-strip.js`, `stop-render-audit.js` en `outbound-voice.js`.

Twee instellingen ontbreken bewust in `examples/settings.json`: `defaultMode: auto` slaat permissie-prompts over, en `remoteControlAtStartup` koppelt elke sessie aan Remote Control. Beide verdienen een eigen, bewuste keuze.

## MCP-servers

Optioneel en per project te kiezen. Kopieer [`examples/mcp.json`](examples/mcp.json) naar `.mcp.json` in je project, of voeg ze los toe:

| Server | Waarvoor | Toevoegen |
|---|---|---|
| `chrome-devtools` | Pagina's inspecteren: console, netwerk, performance | `claude mcp add chrome-devtools -- npx -y chrome-devtools-mcp@1.11.0 --isolated` |
| `playwright` | Browserflows aansturen en screenshotten | `claude mcp add playwright -- npx -y @playwright/mcp@0.0.83` |
| `e2e` | De app live besturen en e2e-tests schrijven | `claude mcp add e2e -- npx -y e2e@0.21.2 mcp` |
| `terminal` | Interactieve sessies: REPL's, prompts, langlopende processen | `claude mcp add terminal -- npx -y mcp-interactive-terminal@1.0.9` |
| `rea` | Reverse engineering als native tools | `claude mcp add rea -- npx -y rea-agents@6.4.0 --mcp` |
| `supabase` | Database, storage en docs van je Supabase-project | `claude mcp add --transport http supabase "https://mcp.supabase.com/mcp?project_ref=JOUW_PROJECT_REF&features=database,storage,docs"` |

Alle versies zijn gepind; updaten is een bewuste stap. Claude in Chrome (je ingelogde browser) en connectors als Gmail en Outlook beheer je in je claude.ai-account.

## poort

`tools/poort/` is poort v0.4.2: een quality gate in één bestand, zonder dependencies.

<img src="assets/poort.svg" alt="Commit-checks, push-checks, PR-gate, CI" width="100%">

Installeren in een repo: `node <pad-naar-deze-harness>/tools/poort/poort.mjs init`. Daarna:

| Commando | Wat |
|---|---|
| `node .poort/poort.mjs doctor` | Welke tools per check ontbreken en of je stack draait |
| `node .poort/poort.mjs run push` | Alle push-checks; ongewijzigde checks komen uit de cache |
| `node .poort/poort.mjs verify` | Controleert na je commit of elke verplichte check bewijs heeft voor exact die commit; `run push` levert dat bewijs |
| `node .poort/poort.mjs e2e --record` | E2E-stappen opnieuw opnemen na een bewuste UI-wijziging |

E2E-opnames draaien op je eigen Claude-seat: geen API-keys, geen proxy. Details per check en profiel: [`tools/poort/README.md`](tools/poort/README.md).

## worktree-care

Elke subagent en elke sessie krijgt een eigen werkboom, met eigen dependencies en testcaches. Niemand ruimt ze op, tot de schijf vol is. `tools/worktree-care/` doet dat, zonder werk te verliezen.

| Commando | Wat |
|---|---|
| `node tools/worktree-care/care.mjs sweep` | Laat zien wat weg zou gaan, met de reden per werkboom. Wijzigt niets |
| `node tools/worktree-care/care.mjs sweep --apply` | Voert het uit |
| `node tools/worktree-care/care.mjs schedule` | Elke drie uur, via launchd of een crontab-regel |
| `node tools/worktree-care/care.mjs doctor` | Delen pnpm, uv en Playwright hun opslag tussen werkbomen |

- **Weg** gaat een werkboom alleen als er niets verloren gaat: geen wijziging, geen onbekend bestand, geen genegeerd bestand dat niet herbouwbaar is, geen commit die op geen remote staat, geen vergrendeling, proces, sessie of container, en drie dagen stil na de merge (zeven als hij alleen gepusht is). De branch blijft; een losse HEAD krijgt dertig dagen een ref onder `refs/worktree-care/`. Het log noemt branch, HEAD en ref, dus elke werkboom is terug te zetten. Een werkboom op een ander volume blijft staan.
- **Slanker** wordt elke andere stille werkboom: alleen mappen die git negeert en die je kunt herbouwen, zoals `node_modules`, `.venv` en testcaches. Nooit `.harness/` of `.e2e/cache/`. Bouwuitvoer zoals `dist/` gaat alleen weg uit een werkboom zonder open werk.
- **Geen antwoord** van git, ps, lsof of docker betekent: niets doen.
- **Docker**: alleen de bouwcache, met een bovengrens. `defaultKeepStorage` in `daemon.json` is een ondergrens. Volumes, containers en images blijven staan.
- **Meet met `df`.** `du` telt gedeelde blokken (APFS, btrfs) per werkboom mee.

Instellingen in `~/.config/worktree-care/config.json`; `roots` (waar je repo's staan) en `autoSweep: true` zetten het automatische deel aan. `minFreeGB` is de vloer; `WORKTREE_CARE_SKIP=<reden>` voor een commando slaat hem één keer over. De melding aan de agent noemt die twee niet: dat is aan jou. Alle sleutels staan in [`lib/config.mjs`](tools/worktree-care/lib/config.mjs).

## Persistent geheugen en Obsidian LLM-wiki

De suite combineert twee lagen voor kennis die over sessies heen meegroeit:

1. **Automatische sessie- en code-memory ([`modules/memory/`](modules/memory/README.md)):** slaat bij elke sessie feiten, beslissingen en open werk op, filtert ruis via een admission-filter (`memory-admission.js`), ondersteunt Claude Code, Codex (inclusief `response_item`-transcripts) en Antigravity (`antigravity-adapter.js`), en bouwt een `PROJECT_INDEX.json` + kennisgrafiek op. Activeer de hooks met `cd modules/memory && bash install.sh`.
2. **Obsidian LLM-wiki (`skills/wiki/` + [`modules/memory/obsidian/SCHEMA.md`](modules/memory/obsidian/SCHEMA.md)):** een platte markdown-vault onder `~/wiki/` met `[[wikilinks]]`, `index.md`, `sources/`, `entities/`, `concepts/` en `summaries/`. Open `~/wiki/` direct in Obsidian voor de grafiekweergave en laat de agent via `/wiki` bronnen toevoegen (`ingest`), vragen beantwoorden uit bestaande kennis (`query`) of dode links en tegenspraken opsporen (`lint`).

## Harness-optimalisatietools

Vier losse, zero-dependency Node 22 tools onder `tools/` om je harness meetbaar licht, schoon, gesynchroniseerd en bewijsbaar te houden (plus 100% negatieve-grensdekking op alle 55 skill-frontmatters, afgedwongen in CI):

| Tool | Doel | Startpunt |
|---|---|---|
| `tools/multi-harness-sync` | Genereert `CLAUDE.md`, `AGENTS.md` en `GEMINI.md` vanuit 1 enkele kernbron en faalt in `--check`-modus op drift tussen Claude Code, Codex en Antigravity | `node tools/multi-harness-sync/sync-harnesses.mjs --check --policy ./my-policy` ([docs](tools/multi-harness-sync/README.md)) |
| `tools/harness-guard` | Bewaakt context-budgetten (root <= 6 KB, genest <= 4 KB, skill-frontmatter <= 25 KB), nul dubbele `claude-*`/`source-command-*`-prefixes, 100% negatieve grenzen en MCP-hygiene (<= 10 actieve servers, geen dode lokale paden) | `node tools/harness-guard/check-harness.mjs --root . --skills ./skills` ([docs](tools/harness-guard/README.md)) |
| `tools/ablation` | Geblindeerde 3-conditie ablation-kit (`A` baseline, `B` gecomprimeerd, `C` zero-prose controle) met cross-model judging en een deterministische `teller/noemer`-scorecard plus prune-oordeel | `node tools/ablation/scorecard.mjs --results results.json --blind-key blind_key.json --judge-scores blind_judge_scores.json` ([docs](tools/ablation/README.md)) |
| `tools/ui-render-guard` | Zero-backend Playwright Chromium render-guard (`assertRenderedHtml`) op `[1440, 390]`: 0 `pageerror`, 0 `console.error`, 0 px overflow, 0 onopgeloste `var(--...)` en 0 gelekte `[data-state="closed"]`-dialogen of klikbare `opacity: 0`-elementen | [`tools/ui-render-guard/README.md`](tools/ui-render-guard/README.md) |

## Geconsolideerde repo's

Vanaf v2.0.0 bundelt `claude-code-harness` alle losse harness-projecten in een enkele onderhouden suite. De volgende losse repo's zijn hierin opgegaan en gearchiveerd:

| Vorige repo | Nu in `claude-code-harness` |
|---|---|
| `claude-harness-public` | `guidelines/AGENTS.md`, `docs/philosophy.md`, `hooks/optional/`, `tools/harness-guard/` |
| `claude-supergoal` | `skills/supergoal/` (incl. evaluator-gate, council-gate en Codex native Pause/Play Goals) |
| `claude-loops` | `skills/{bouw,fix,polijst,speur,dicht,waak,keten}-loop/` |
| `infinite-agent-memory` | `modules/memory/` (volledige memory engine, graph, admission-filter, Codex/Antigravity adapters en 70 tests) |
| `soul-md` | `guidelines/SOUL.md` (`install.sh --with-soul`) |

## Onderhoud en CI

Overnemen, onderhouden, herstructureren en opschonen per onderwerp: [`docs/ONDERHOUD.md`](docs/ONDERHOUD.md).

Elke PR en push naar `main` draait CI: skill-namen, frontmatter en 100% negatieve-grensdekking op alle 55 skills, `guidelines/{CLAUDE,AGENTS,SOUL}.md` <= 6 KB, dekking van elke skill in deze README en `docs/ONDERHOUD.md`, versie- en hook-consistentie, persoonlijke-pad- en IP-lekscan over de hele repo inclusief `modules/memory/`, syntax van alle shell/Python/Node-scripts, README-visuals reproduceerbaar uit `assets/visuals.json`, gedragstests (`tests/` incl. `worktree-care`), de volledige `tools/poort`-testsuite, de volledige `modules/memory`-testsuite, de `repo-hygiene` e2e-suite, de `superaudit`-tests en de `seo`-quickcheck-tests.

## Statusline (optioneel)

Context-gebruik, actieve tools, agents en voortgang in je statusbalk: [claude-hud](https://github.com/jarrodwatts/claude-hud) van Jarrod Watts.

```
/plugin install claude-hud
/claude-hud:setup
```

## Herkomst en licenties

| Onderdeel | Bron | Licentie |
|---|---|---|
| Methodiek-basis | [Superpowers](https://github.com/obra/superpowers) v5.1.0 van Jesse Vincent | MIT (zie `LICENSE`) |
| `find-bugs` | [getsentry/skills](https://github.com/getsentry/skills) | Apache-2.0 |
| `make-interfaces-feel-better` | [jakubkrehel](https://github.com/jakubkrehel/make-interfaces-feel-better) | MIT |
| `e2e` | [tester-army/e2e](https://github.com/tester-army/e2e) | Apache-2.0, met NOTICE |
| `fixing-accessibility` | [ibelick/ui-skills](https://github.com/ibelick/ui-skills) | MIT |
| `transitions-dev` | [Jakubantalik/transitions-dev](https://github.com/Jakubantalik/transitions-dev) | MIT |
| `emil-design-eng` en de motion-skills | Emil Kowalski | MIT |
| `batch-grill-me` | gebaseerd op grilling uit [mattpocock/skills](https://github.com/mattpocock/skills) | MIT |
| `superaudit` | eigen skill; alleen de Python-standaardbibliotheek | MIT |
| `code-audit` | gebaseerd op open-code-review-delegate uit [alibaba/open-code-review](https://github.com/alibaba/open-code-review), aangepast (zie `NOTICE`) | Apache-2.0 |
| `humanizer` | eigen skill; ideeën uit onder meer [quiron](https://github.com/ilien-dev/quiron), [humanizer-stack](https://github.com/JensHeitmann/humanizer-stack) en [no-ai-slop](https://github.com/petergyang/no-ai-slop), zonder overgenomen code of tekst (zie `references/bronnen.md`) | MIT |
| `rea` | eigen skill rond [morluto/rea](https://github.com/morluto/rea) 6.4.0, met de upstream-instructies in `references/upstream/` | MIT |
| `readme` | eigen skill; de verhaallijn (probleem, bewijs dat het werkt, trade-off) volgt [andrej-karpathy-skills](https://github.com/forrestchang/andrej-karpathy-skills) | MIT |
| `seo` | eigen skill; alleen de Python-standaardbibliotheek, gebaseerd op officiele Google/Bing-documentatie en open-source SEO-workflows | MIT |
| `tools/poort/` | Reforge Recruitment | Niet MIT: `UNLICENSED`, alle rechten voorbehouden; inzien mag, hergebruik alleen met toestemming |

Overgenomen skills hebben hun licentie in hun eigen map.
