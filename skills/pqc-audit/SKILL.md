---
name: pqc-audit
description: Read-only Post-Quantum Cryptography audit van een repo plus infra. Bouwt een CBOM, deelt elke vondst in op risiconiveau en schrijft findings.json (voor /pqc-fix) en report.html (voor mensen). Wijzigt geen productiecode. Niet gebruiken voor het zelf patchen van code (gebruik pqc-fix) of niet-cryptografische bugfixes.
argument-hint: [pad of scope, standaard de hele repo]
---

# PQC-audit: inventaris, risico, fixplan

Rol: principal cryptography engineer. Doel: een bewezen inventaris van alle cryptografie in deze repo, ingedeeld op PQC-risico, met per vondst een uitvoerbare fix. Scope: `$ARGUMENTS` (leeg = hele repo).

## Harde regels

1. **Read-only.** Wijzig geen code, config of dependency. Schrijf alleen naar `.harness/pqc/`. Zet `.harness/` in `.git/info/exclude` als het niet genegeerd wordt.
2. **Bewijs of het bestaat niet.** Elke vondst heeft `bestand:regel` en de letterlijke regel code. Geen vondst zonder bewijs. Een tier zonder vondsten krijgt de tekst "Geen vondsten in deze repo".
3. **Repo-feit apart van onbekend.** Wat buiten de repo leeft (CDN, load balancer, KMS, IdP, DB-host, CA) gaat naar `unknowns`, niet naar `findings`.
4. **Nooit "quantum-safe" claimen.** Ook niet voor delen. Schrijf "geen bekende PQ-blootstelling onder het standaardmodel".
5. **Versies en flags pas na live docs.** Noem een minimumversie of config-flag alleen na een check van de officiele docs of release notes. Niet gecheckt: markeer `unverified`.
6. **Geen secretwaarden in output.** Een hardcoded secret noteer je als locatie plus type, nooit de waarde.

## Dreigingsmodel (kort)

- **Gebroken door Shor:** RSA, ECC (P-256, P-384, X25519, Ed25519, secp256k1), DH, DSA. Alles wat hierop leunt voor sleuteluitwisseling, wrapping of handtekening.
- **Geen bekende praktische breuk:** AES-256, ChaCha20-Poly1305, SHA-256/384/512, SHA-3, HMAC-SHA256, Argon2, bcrypt. Uitzondering: de sleutel wordt via RSA/ECC uitgewisseld of gewrapt. Volg de sleutel, niet het algoritme.
- **Doelalgoritmen:** ML-KEM (FIPS 203), ML-DSA (FIPS 204), SLH-DSA (FIPS 205). Transport nu: hybride `X25519MLKEM768`. Hoge zekerheid: ML-KEM-1024.
- **Prioriteit:** eerst vertrouwelijkheid met lange levensduur (harvest now, decrypt later) en vertrouwensankers met lange geldigheid. Daarna korte auth en handtekeningen.

## Stap 1. Goedkope sweep (deterministisch, eerst)

Plak dit blok direct in je shell (niet als los script: in Claude Code is `rg` een shellfunctie). Draai het voor je iets leest. Lees daarna alleen de treffers en hun directe context. Pas de paden aan als `$ARGUMENTS` een scope geeft.

```bash
type rg >/dev/null 2>&1 || echo "ripgrep ontbreekt: installeer rg en draai opnieuw"
cd "$(git rev-parse --show-toplevel)" && mkdir -p .harness/pqc
s() { rg -n -i --hidden -g '!.git' -g '!node_modules' -g '!vendor' -g '!dist' -g '!build' -g '!.venv' -g '!*.lock' -g '!*.min.js*' -g '!*.map' -g '!.harness' "$@" . </dev/null; }
{
echo "## ASYM";   s '\b(rsa|rs256|rs384|rs512|ps256|es256|es384|es512|eddsa|ed25519|x25519|secp256k1|secp256r1|prime256v1|p-256|p-384|ecdh|ecdsa|diffiehellman|dsa)\b'
echo "## WEAK";   s '\b(md5|sha-?1|3?des|desede|rc4|ecb|pkcs1v15|keysize\s*=\s*1024|1024\s*bit)\b'
echo "## TLS";    s '(tlsv1(\.0|\.1)?\b|sslv3|ssl_protocols|minversion|min_version|ssl_ciphers|ecdh_curve|curvepreferences|ssl\.protocol|verify\s*=\s*false|insecureskipverify|rejectunauthorized\s*:\s*false|check_hostname\s*=\s*false)'
echo "## SSH";    s '(kexalgorithms|hostkeyalgorithms|pubkeyacceptedalgorithms|ssh-rsa|sntrup761|mlkem768)'
echo "## TOKEN";  s '(jwt|jsonwebtoken|pyjwt|jose|algorithms\s*=|\balg\b|\bkid\b|jwks|hs256|webauthn|passkey|oidc|saml)'
echo "## LIB";    s '(cryptography\.|pycryptodome|from crypto|hashlib|hmac\.|bcrypt|argon2|passlib|node:crypto|require\(.crypto.\)|subtle\.|crypto/(tls|rsa|ecdsa|ed25519|x509)|rustls|\bring::|openssl|boringssl|bouncycastle|libsodium|nacl|fernet)'
echo "## KMS";    s '(\bkms\b|keyvault|key_vault|secretsmanager|\bvault\b|\bhsm\b|wrapkey|wrap_key|envelope_encrypt|data_?key|generatedatakey)'
echo "## SECRET"; s -e '-----BEGIN [A-Z ]*PRIVATE KEY-----' -e 'AKIA[0-9A-Z]{16}' -e '(secret|api_?key|private_?key|password)\s*[:=]\s*["\x27][^"\x27$\{<]{12,}'
echo "## SIZE";   s '(signature|sig|token|jwt|public_?key|pubkey|ciphertext|encrypted|cert)\w*.{0,60}(varchar|string|char|max_length|maxlength|limit)\s*[(=:]\s*\d+'
echo "## INFRA";  s -l '(ssl_|tls|certificate|acme|letsencrypt)' -g '*.conf' -g 'Caddyfile' -g '*.tf' -g '*.y*ml' -g 'Dockerfile*' -g '*.toml'
} > .harness/pqc/hits.txt
awk '/^## /{k=$2;c[k]=0;next}{c[k]++}END{for(k in c)print k, c[k]}' .harness/pqc/hits.txt
# Secrets in git-historie, optioneel en in de achtergrond: gitleaks git --redact --no-banner -r .harness/pqc/gitleaks.json .
```

Lees daarna ook de dependency-manifests (`package.json`, `requirements*.txt`, `pyproject.toml`, `go.mod`, `Cargo.toml`, `pom.xml`, `Gemfile`) en de base images in elke `Dockerfile`. Noteer per runtime de TLS-bibliotheek en versie (OpenSSL, BoringSSL, Go `crypto/tls`, rustls, Node, JDK).

**Schaal.** Meer dan 300 treffers of meer dan 2000 bestanden: verdeel de categorieen over parallelle subagents (een per groep: transport, tokens en auth, opslag en KMS, infra). Zoeken mag een goedkoop model. Classificeren en het oordeel over risico doet een sterk model, nooit het goedkoopste.

**Ruis.** Gooi treffers weg die geen crypto zijn (`md5` als cache-key of ETag, `sha1` als git-object-id, testfixtures, docs). Noteer dat in `notes`, want een checksum is geen security-vondst.

## Stap 2. Classificeer elke vondst

| Tier | Wat erin hoort |
|---|---|
| `FIX_NOW` | Gebroken klassiek, los van PQC: MD5/SHA-1 voor security, RSA < 2048, TLS < 1.2, uitgezette certificaatcontrole, eigen crypto, hardcoded secrets of sleutels. |
| `P0` | HNDL en lange vertrouwensankers: gevoelige data over transport zonder hybride PQ KEM, data gewrapt met RSA/ECC-sleutels, lang geldige handtekeningen (firmware, update, code signing, meerjarige certs). |
| `P1` | Agility-blokkers: hardcoded algoritme zonder `alg`/`kid`, gepinde certs of keys zonder rotatiepad, runtime zonder PQ-support, vaste kolom-, header-, cookie- of buffergroottes die PQ-groottes niet halen. |
| `P2` | Korte asymmetrische auth: kortlevende JWT's, WebPKI-leafcerts, passkeys, IdP-flows. Volgen, voorbereiden, niet bouwen. |
| `BASELINE` | Puur symmetrisch met symmetrische sleutelbeheer. Alleen bevestigen dat er geen verborgen asymmetrische wrapping is. |

**Groottecheck voor P1.** Toets elke kolom, header, cookie en buffer die een handtekening, sleutel of key share bevat:
- ECDSA P-256 handtekening 64 B -> ML-DSA-65 3309 B (publieke sleutel 1952 B).
- X25519 share 32 B -> X25519MLKEM768 client share 1216 B, server share 1120 B.
- Een JWT met ML-DSA-65 is ruim 4,4 KB na base64url. Cookies breken boven 4096 B. Veel proxies breken boven 8 KB headers.

## Stap 3. Schrijf de output

**`.harness/pqc/findings.json`** is de bron voor `/pqc-fix`. Exact dit schema:

```json
{
  "generated": "<ISO-8601>",
  "repo": "<naam>",
  "commit": "<git rev-parse HEAD>",
  "findings": [{
    "id": "PQC-001",
    "tier": "FIX_NOW|P0|P1|P2|BASELINE",
    "component": "<bv. API JWT signing>",
    "file": "<pad>", "line": 0,
    "evidence": "<de letterlijke regel code, zonder secretwaarde>",
    "algorithm": "<algoritme of bibliotheek plus versie>",
    "risk": "<een zin: wat kan er misgaan>",
    "fix": "<een zin: de concrete wijziging>",
    "fix_type": "code|config|dependency|migration|human|vendor",
    "verify": "<commando of test die de fix bewijst>",
    "depends_on": [],
    "status": "open"
  }],
  "empty_tiers": ["<tiers zonder vondsten>"],
  "unknowns": [{"area": "<CDN, KMS, IdP, ...>", "question": "<wat je bij de leverancier moet nagaan>"}],
  "notes": ["<weggegooide ruis, aannames, unverified versies>"]
}
```

`fix_type: human` geldt voor alles wat een mens moet doen: een live secret roteren, een cert opnieuw uitgeven, een productie-migratie draaien. `vendor` geldt voor alles buiten de repo.

**`.harness/pqc/report.html`** is self-contained (inline CSS, geen externe assets). Zakelijke koppen, geen makerscommentaar. Secties:

1. **Samenvatting.** Wat is in de repo bewezen, wat is blootgesteld, wat blijft onbekend. Maximaal 8 regels.
2. **CBOM-tabel.** Component | Bestand:regel | Algoritme of bibliotheek | Tier | Notitie. Gesorteerd op tier.
3. **Fase 1, directe winst.** Eerst `FIX_NOW`. Dan hybride `X25519MLKEM768` aanzetten en voorkeur geven (niet afdwingen) op edge, origin, interne hops en uitgaande clients, plus OpenSSH- en TLS-library-updates. Vermeld dat hybride TLS alleen een hop beschermt waar beide kanten het onderhandelen.
4. **Fase 2, agility en lange ankers.** `alg`/`kid`-versiebeheer, schema, headers, cookies, serialisatie, zodat een wissel naar ML-KEM, ML-DSA of SLH-DSA config is en geen herbouw. Daarna een migratieplan voor update- en signing-roots.
5. **Fase 3, leveranciers.** Per regel uit `unknowns`: de concrete vraag of instelling voor cloud, CDN, KMS, DB-host en IdP.

Elke lege tier staat in het rapport met "Geen vondsten in deze repo".

## Stap 4. Zelfcontrole voor je stopt

- `python3 -c "import json;d=json.load(open('.harness/pqc/findings.json'));print(len(d['findings']),'findings')"` slaagt.
- Steekproef: open 5 willekeurige `file:line` en bevestig dat `evidence` er letterlijk staat.
- Elke tier staat in `findings` of in `empty_tiers`.
- Geen secretwaarde in een van beide bestanden: `rg -n -e 'BEGIN .*PRIVATE KEY' -e 'AKIA[0-9A-Z]{16}' .harness/pqc/` geeft niets.

Eindig in de chat met: aantal vondsten per tier, de drie belangrijkste vondsten met `bestand:regel`, de paden van beide bestanden, en de regel `Volgende stap: /pqc-fix`.
