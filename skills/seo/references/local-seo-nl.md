# Lokale SEO, Google Maps Pack en Reviews (NL/EU)

## 1. Twee aparte wedstrijden

Een lokale zoekopdracht (`loodgieter Amsterdam`, `dienst plaatsnaam`) heeft twee gescheiden uitslagen:

1. **Google Maps Pack (top 3):** gestuurd door primaire categorie-relevantie, fysieke afstand tot de zoeker en prominentie (recente reviews, reactiesnelheid, echte vermeldingen). Voor buurgemeenten buiten het vestigingsadres is de Maps Pack door afstand vaak onhaalbaar; daar win je via organisch.
2. **Organische top 10:** gestuurd door specifieke money pages, inhoudelijke diepte, interne links, technische gezondheid en domeinautoriteit.

## 2. Google Business Profile (GBP) regels

- **Exacte echte bedrijfsnaam.** Voeg nooit zoekwoorden, plaatsnamen of slogans toe aan de GBP-naam. Het riskeert directe profielschorsing (ook al geven expert-enquetes het hoge impact).
- **Een profiel per echte vestiging.** Geen virtuele kantoren of postbussen. Service-area bedrijven gebruiken een profiel en verbergen het adres.
- **Primaire categorie zo specifiek mogelijk**, aangevuld met relevante secundaire categorieen, diensten, echte openingstijden, contactlink en eigen foto's.
- **Gereguleerde sectoren (zorg, finance, legal):** vermijd "gratis"-claims of ongeverifieerde resultaatbeloftes in GBP-posts (Google wijst die af op contentbeleid).
- **Geen live GBP-API zonder bewijs:** de Q&A-API is uitgefaseerd; zonder handmatig ingevuld `gbp.json` of live browsercheck is de GBP-status altijd `unmeasured`. Automatiseer geen blinde clicks op Google-modals die het account kunnen flaggen.

## 3. Reviews: strengste regel van Google en de Nederlandse ACM

Volg altijd de strengste norm van Google's bijdragebeleid en de ACM Leidraad bescherming online consument:

- **Geen beloning of korting** in ruil voor een review (Google verbiedt elke incentive, ook met vermelding).
- **Geen review-gating:** stuur exact hetzelfde reviewverzoek naar elke klant (nooit eerst filteren op "tevreden?"). Geen personeelsquota, geen druk op locatie, geen selectief verwijderen van negatieve reviews.
- **Geen nepreviews en geen AI-geschreven klantreviews.** De ACM kan boetes opleggen tot EUR 900.000 per overtreding en de ondernemer blijft aansprakelijk.
- **Wel doen:** een vast, laagdrempelig verzoek na levering of afspraak, snel en persoonlijk reageren op elke review (binnen 48 uur), en reviewplatformen spreiden waar relevant (Google + sectorgidsen).

## 4. Locatiepagina's zonder doorway-risico

Plaatsnaam-wisselende sjablonen ("swap Stad A -> Stad B -> Stad C") vallen onder Google's doorway-beleid en worden gededupliceerd of onderdrukt.

- Bouw alleen een aparte locatiepagina als er echte lokale zoekvraag is en de pagina **inhoudelijk eigen waarde** biedt: lokale marktkennis, concrete cases of samenwerkingen in die regio, bereikbaarheid/reistijd, en specifieke vragen voor die regio.
- **Adres en NAP in schema en zichtbare tekst:** gebruik altijd het echte vestigingsadres uit het bedrijfsprofiel. Combineer nooit de straatnaam van het hoofdkantoor met een postcode of plaatsnaam van de doelstad. Gebruik `areaServed` in `LocalBusiness` JSON-LD voor het verzorgingsgebied.
- **Consistentie met gebruikersoog:** NAP-mismatches op eigen site en hoofdgidsen (KvK, Google, branchegidsen) fix je primair omdat ze bezoekers en AI-antwoorden misleiden.

## 5. Lokale concurrentie-research

- **Snelle API-route (laagste kosten):** `treg.to/local-business` (`superdesigndev/treg`, pay-per-call) voor geverifieerde NAP, reviews, Google Maps rank, live Google + Meta ads en GEO-status.
- **Handmatige top-5 inventarisatie:** breng reviewaantal, primaire categorie, paginadiepte en ontbrekende dienstpagina's van de top 5 lokale rivalen in kaart.
- Noteer bij elke lokale factor duidelijk of het een officiele Google-regel (`OFFICIAL`) of expertmening (`OPINION`, bijv. Whitespark) is; presenteer nooit ongeverifieerde wegingen als gemeten feiten.
