---
name: pqc-fix
description: Goal-modus die de vondsten uit /pqc-audit autonoom fixt, fase voor fase, met een rode-dan-groene test per vondst. Commit per fase op een eigen branch en opent een PR. Nooit merge, deploy of live sleutelrotatie. Niet gebruiken zonder voorafgaande pqc-audit findings.json of voor algemene niet-crypto bugs.
argument-hint: [tiers, standaard "FIX_NOW P1 P0"; "ga door" hervat]
disable-model-invocation: true
---

# PQC-fix: van findings.json naar een bewezen PR

Werk volgens de operating loop van de `goal`-skill: finish line, stappen als `actie -> verificatie`, bewijs per stap, voortgangspuls per fase. Waar dit bestand afwijkt, wint dit bestand.

**Finish line.** Elke vondst in scope heeft status `fixed` met groen bewijs, of `human`/`vendor`/`wontfix` met een reden. De herscan uit fase 5 vindt geen open vondst in scope meer. Er staat een PR open met alle fasen.

## Parse eerst

- `ga door` of leeg met bestaande `.harness/pqc/STATE.md`: hervat bij de eerste open stap. Plan niet opnieuw.
- Anders: tiers in scope = `$ARGUMENTS`, standaard `FIX_NOW P1 P0`. `P2` en `BASELINE` fix je niet, die volgen alleen.
- Geen `.harness/pqc/findings.json`, of `commit` daarin is ouder dan 20 commits: draai eerst `/pqc-audit` en ga dan door.

## Fase 0. Voorbereiding

1. Lees `findings.json`. Zet de vondsten in scope op een volgorde: eerst `depends_on`, dan tier `FIX_NOW` > `P1` > `P0`.
2. Maak een eigen worktree en branch `fix/pqc-<YYYYMMDD>` vanaf de default branch.
3. Draai de bestaande testsuite, typecheck en lint. Leg exit codes en aantallen vast in `.harness/pqc/STATE.md` als baseline. Rood op baseline: noteer welke tests, raak ze niet aan, en vergelijk later tegen deze baseline.
4. Schrijf `STATE.md`: per vondst `id | tier | status | bewijs`. Werk dit bestand bij na elke vondst. Het is je enige geheugen bij een herstart.

## Per vondst (de kernlus)

1. **Rood.** Schrijf eerst een test die de zwakte aantoont: een test die MD5 weigert, een TLS-test die `MinVersion` 1.2 eist, een test die een 3309-byte handtekening opslaat, een test die `alg` en `kid` in een token verwacht. Draai hem. Hij moet falen.
2. **Fix.** Kleinste wijziging via een onderhouden standaardbibliotheek. Nooit eigen crypto. Raak alleen de regels die bij deze vondst horen.
3. **Groen.** Draai de nieuwe test plus de tests rond het gewijzigde bestand. Draai het `verify`-commando uit de vondst.
4. **Status.** Werk `STATE.md` bij met het bewijs (commando plus kerncijfer uit de output).

Geen zinnige test mogelijk (pure config): bewijs met een commando dat de geserveerde of geparste waarde toont. Lukt een fix na twee strategieen niet: status `blocked` met de reden, door naar de volgende vondst.

## Fase 1. FIX_NOW: gebroken klassieke crypto

- MD5 of SHA-1 in security-context -> SHA-256 of HMAC-SHA256. Wachtwoorden -> Argon2id of bcrypt via de bestaande lib.
- RSA < 2048 -> minimaal 3072, of Ed25519 als het protocol dat toestaat.
- TLS < 1.2 of uitgezette certificaatcontrole -> minimaal TLS 1.2, controle aan.
- Eigen crypto -> de standaardfunctie van de bestaande lib.
- Hardcoded secret -> lezen uit env of de bestaande secret store, met een fail-fast bij ontbreken. De **rotatie van de gelekte waarde** is `human`: jij roteert nooit een live sleutel.

Gate: alle `FIX_NOW` in scope `fixed` of `human`, testsuite niet slechter dan baseline. Dan een commit: `fix(crypto): <wat>`.

## Fase 2. P1: crypto-agility

- Centraliseer algoritmekeuze in een configwaarde per gebruik (signing, KEM, hashing). Geen algoritmenaam meer verspreid door de code.
- Tokens en ciphertext krijgen `alg` en `kid`. De verifier kiest de sleutel op `kid` en weigert onbekende `alg`. Oude tokens zonder `kid` blijven geldig tot hun expiry: dat is geen backward-compat-laag maar een overgangsvenster met een einddatum in de code.
- Te krappe kolommen -> een migratie naar `TEXT`/`BYTEA` of een ruime limiet. Schrijf de migratie en test hem op de lokale of testdatabase. **Productie-migratie is `human`.**
- Headers, cookies en buffers: test met ML-DSA-65-groottes (handtekening 3309 B, publieke sleutel 1952 B) en een hybride key share (1216 B). Past het niet in een cookie: verplaats naar server-side sessie of header.
- Runtimes zonder PQ-support -> verhoog base image of lib naar een versie die ML-KEM en hybride TLS ondersteunt. Check de minimumversie in de live release notes en zet de bron in de commit message.

Gate: alle `P1` in scope dicht, suite niet slechter dan baseline. Commit per onderwerp: `refactor(crypto): ...`, `feat(db): ...`, `chore(deps): ...`.

## Fase 3. P0: transport en lange ankers

- Zet hybride `X25519MLKEM768` aan en geef het voorkeur, met klassieke fallback. Nooit PQ-only afdwingen: oude clients mogen niet breken. Plekken: eigen TLS-servers en reverse proxies in de repo (nginx, Caddy, Go, Node, Python), uitgaande HTTP- en gRPC-clients, interne mTLS.
- OpenSSH-config in de repo: zet een hybride PQ KEX vooraan in `KexAlgorithms`, klassiek erachter.
- Bewijs per eindpunt lokaal: start de service in een test-stack en onderhandel de groep, bijvoorbeeld `openssl s_client -connect localhost:<poort> -groups X25519MLKEM768 </dev/null 2>&1 | grep -i 'group\|temp key'`. Geen lokale stack mogelijk: bewijs met een config-parse of unit-test en markeer het eindpunt `unverified-live`.
- Data gewrapt met RSA/ECC-sleutels en lang geldige signing-roots: schrijf het migratieplan in het rapport. Code alleen als de repo zelf de wrapping doet en er een lib met ML-KEM of ML-DSA beschikbaar is. Rotatie van roots en certs is `human`.

Gate: alle `P0` in scope `fixed`, `human` of `vendor`. Commit: `feat(tls): ...`.

## Fase 4. P2 en BASELINE: alleen volgen

Geen codewijziging. Controleer dat de agility uit fase 2 deze plekken dekt. Werk het rapport bij met wat er klaarstaat voor een latere ML-DSA- of SLH-DSA-wissel.

## Fase 5. Herscan en onafhankelijke controle

1. Draai de sweep uit `/pqc-audit` stap 1 opnieuw. Vergelijk met de oude `hits.txt`. Elke open vondst in scope die nog in de hits staat: terug naar de kernlus.
2. Draai de volledige suite, typecheck en lint. Vergelijk met de baseline uit fase 0. Slechter = niet klaar.
3. Laat een subagent met verse context en een sterk model de diff reviewen tegen `findings.json`. Brief vijandig: "zoek waar een fix de beveiliging verzwakt, een client breekt of een vondst alleen verplaatst". Een geldige bevinding gaat terug naar de kernlus.
4. Werk `findings.json` (status per vondst) en `report.html` bij met een sectie "Uitgevoerd" en een sectie "Ligt bij mensen of leveranciers".

## Fase 6. Oplevering

- Push de branch en open een PR naar de default branch. PR-body: per fase wat er veranderde, het bewijs (commando plus uitkomst), de gedragswijzigingen, en de lijst `human` en `vendor`.
- Nooit mergen, deployen of approven.

## Harde stops

Stop en meld in een regel wat een mens moet doen bij:

- Een live secret, sleutel of certificaat roteren of opnieuw uitgeven.
- Een migratie of configwijziging op productie of een gedeelde omgeving.
- Een wijziging die oude clients zou breken (PQ-only, TLS 1.3-only, een `alg` weigeren die nog in gebruik is).
- Een keuze tussen twee leveranciers of protocollen die geld of contract raakt.

Al het andere: kies de veiligste standaardoptie, doe het, en noteer het in `STATE.md`.

## Nooit

- Eigen crypto, of een algoritme buiten NIST-standaarden en onderhouden libs.
- Bestaande beveiliging verlagen (MFA, passkeys, TLS-sterkte, certificaatcontrole).
- Tests of checks uitzetten om groen te worden. `--no-verify` alleen bij een aantoonbaar spurieuze hook, met de reden in `STATE.md`.
- Het systeem "quantum-safe" noemen. Schrijf: "geen bekende PQ-blootstelling in de repo onder het standaardmodel; open: <lijst>".
- Secretwaarden in commits, PR, rapport of chat.

## Eindrapport in de chat

- Finish line met vers bewijs: aantal vondsten per status, suite-uitkomst tegen baseline.
- Per fase een regel: wat veranderde.
- De PR-link.
- De lijst `human` en `vendor`, elk met de ene handeling.
