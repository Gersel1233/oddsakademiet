# Callster – telefonbestillinger direkte ind i Spiis

Callster (callster.dk) er en AI-telefonsvarer. Når nogen ringer for at bestille mad,
kan Callster nu:

1. **slå op, hvad der kan bestilles** en given dag (dagens ret, menukort, priser,
   tider, om der er åbent for take-away og/eller spis her),
2. **lægge bestillingen ind**, så den lander i admin præcis som en bestilling fra
   hjemmesiden (med "📞 Bestilt over telefonen (Callster)" i beskeden),
3. **finde en bestilling** ud fra telefonnummer og/eller dato, så den kan svare
   "ja, vi har din bestilling til i morgen kl. 17:30".

Callster kommer kun ind med en **nøgle**, som du selv laver og kan slette igen i admin.

---

## Til dig (ejeren) – tre trin

**1. Kør filen i Supabase (kun én gang)**
Åbn Supabase → **SQL Editor** → **New query** → indsæt hele indholdet af
`supabase/callster.sql` → **Run**. Der skal stå
*"Callster er klar …"* nederst. Filen rører ikke ved dine bestillinger, menukort
eller indstillinger, og den kan køres igen uden skade.

**2. Lav en nøgle i admin**
Admin → **Indstillinger** → **📞 Integrationer – Callster** → skriv evt. et navn →
**＋ Lav ny nøgle**. Nøglen (den starter med `spiis_`) vises **kun denne ene gang** –
tryk **📋 Kopiér nøglen** med det samme. Mister du den, sletter du den bare og laver en ny.

**3. Giv nøglen til Callster**
Send nøglen til Callster sammen med resten af denne vejledning (afsnittet
"Til Callster" herunder). Del den kun med Callster – den giver adgang til at
oprette og slå bestillinger op.

**Stop adgangen:** tryk **Slet** ved nøglen i admin. Den virker ikke længere fra
samme sekund.

Godt at vide:
- Telefonbestillinger følger **præcis de samme regler** som hjemmesiden: lukkede
  dage, ferie, pause-knappen ("sluk for online bestilling"), weekend uden
  bestilling, udsolgt, "få tilbage", tider pr. dag og emballage ved take-away.
  Trykker du pause, siger Callster pænt nej, til du åbner igen.
- Priserne kommer altid fra dit menukort og din dagens ret i admin – Callster
  kan ikke selv sætte en pris.
- Kunden får **ikke** den automatiske sms-bekræftelse (den sendes kun ved
  bestillinger fra hjemmesiden). Callster bekræfter i telefonen i stedet.
- Under "Sidst brugt" ved nøglen kan du se, om Callster faktisk bruger den.
- Spiis Tapas og specialer fra nyheder kan ikke bestilles gennem Callster – kun
  dagens ret og menukortet. Dem bestiller kunden stadig på spiis.dk.

---

## Til Callster – teknisk opsætning

Alle kald er `POST` til:

```
https://jhdlxexgrwvuoqetcgbt.supabase.co/rest/v1/rpc/<funktion>
```

Headers på **hvert** kald:

| Header | Værdi |
|---|---|
| `apikey` | Spiis' offentlige anon-nøgle (`anonKey` i `js/config.js` – den er lavet til at ligge offentligt) |
| `Content-Type` | `application/json` |
| `x-api-key` | Spiis-nøglen fra admin (`spiis_` + 40 tegn) |

Den nuværende anon-nøgle (fra `js/config.js`):

```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpoZGx4ZXhncnd2dW9xZXRjZ2J0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI5ODI2NDYsImV4cCI6MjA5ODU1ODY0Nn0.EfsaL3HSMIinQcs4fJq7_282Q8jFm7wXkRQh614Sb-s
```

Brug altid `POST` (også til opslag) – et opslag noterer, hvornår nøglen sidst blev brugt.

### Forkert eller slettet nøgle

HTTP **401** med:

```json
{ "code": "PT401", "message": "ugyldig nøgle",
  "hint": "Send Spiis-nøglen (spiis_…) i headeren x-api-key. …", "details": null }
```

AI'en skal sige: *"Jeg kan desværre ikke tage imod bestillinger lige nu – ring
venligst direkte til Spiis på 93 99 58 58."* (og Callster bør give Spiis besked).

Alle andre svar er HTTP 200 med JSON, hvor `ok` er `true` eller `false`. Når `ok`
er `false`, står grunden i `reason`, og **`besked` er en færdig dansk sætning**,
som AI'en kan sige til den, der ringer.

---

### 1) `callster_info` – hvad kan bestilles?

Body (dato er valgfri – uden dato bruges i dag, dansk tid):

```json
{ "p_dato": "2026-12-07" }
```

Svar (forkortet):

```json
{
  "ok": true,
  "dato": "2026-12-07",
  "dato_tekst": "mandag d. 7. december",
  "nu": "2026-11-30T17:53",
  "kan_bestilles": true,
  "grund": null,
  "besked": "Der kan bestilles både take-away (16:00–19:00) og spis her (16:00–20:30).",
  "dagens_besked": "Husk: kun kontant i dag",
  "aabningstid": { "aabner": "16:00", "lukker": "22:00" },
  "typer": {
    "togo":  { "aaben": true, "grund": null, "fra": "16:00", "til": "19:00",
               "ledige_tider": ["16:00","16:30","17:00","17:30","18:00","18:30","19:00"] },
    "spise": { "aaben": true, "grund": null, "fra": "16:00", "til": "20:30",
               "ledige_tider": ["16:00","16:30", "…", "20:30"] }
  },
  "dagens_retter": [
    { "navn": "Boller i karry", "beskrivelse": "Med ris og æble", "pris": 75,
      "tilbage": 7, "udsolgt": false, "kan_bestilles": true }
  ],
  "menukort": [
    { "navn": "Smash-burger", "kategori": "Burgere", "pris": 95, "tilbage": 5 },
    { "navn": "Panini", "kategori": "Burgere", "pris": 70,
      "valg": [ { "navn": "Skinke og ost", "tillaeg": 0 },
                { "navn": "Kylling og pesto", "tillaeg": 5 } ] },
    { "navn": "Chili cheese tops", "kategori": "Friture" }
  ],
  "udsolgt": ["Fadøl"],
  "emballage": { "pris_pr_ret": 10,
                 "regel": "Ved take-away lægges 10 kr. emballage til pr. ret – ikke for drikkevarer og dip." }
}
```

Sådan læses det:
- `kan_bestilles: false` → sig `besked` og foreslå en anden dag.
- `typer.togo` / `typer.spise` → om take-away / spis her er muligt, og **hvilke
  tider** der kan vælges (`ledige_tider`, hver halve time). Kun de tider kan bruges.
- `tilbage` mangler = ingen grænse. `pris` mangler = prisen oplyses i caféen.
- `valg` → retten fås i flere udgaver; spørg kunden hvilken (tillæg i kr.).
- `udsolgt` → varer der er udsolgt lige nu.
- Bestillinger tages op til 14 dage frem, og i dag kun til tider mindst 20 minutter frem.

---

### 2) `callster_opret_bestilling` – læg en bestilling ind

**Bemærk:** hele bestillingen ligger inde i `"p"`.

```json
{
  "p": {
    "dato": "2026-12-07",
    "tid": "17:30",
    "type": "togo",
    "navn": "Ole Jensen",
    "telefon": "+45 40 11 22 33",
    "besked": "Uden løg på den ene",
    "personer": null,
    "egen_emballage": false,
    "ref": "opkald-8f2a91",
    "varer": [
      { "navn": "Smash-burger", "antal": 2 },
      { "navn": "Panini", "valg": "Kylling og pesto", "antal": 1 },
      { "navn": "Sodavand", "antal": 2 }
    ]
  }
}
```

| Felt | Krav |
|---|---|
| `dato` | `ÅÅÅÅ-MM-DD` |
| `tid` | `TT:MM`, en af `ledige_tider` fra `callster_info` (`17.30` godtages også) |
| `type` | `togo` (take-away) eller `spise` (spis her) |
| `navn`, `telefon` | påkrævet (telefon: mindst 6 tegn af cifre, mellemrum, `+`, `-`) |
| `personer` | påkrævet ved `spise` (1–500), ignoreres ved `togo` |
| `varer` | navn som i `callster_info` (store/små bogstaver og bindestreger er ligegyldige), `antal` 1–50, `valg` når varen har udgaver. `"Dagens ret"` virker, når der kun er én dagens ret |
| `besked` | valgfri – kommer med på køkkenets seddel |
| `egen_emballage` | valgfri – `true` hvis kunden har egen emballage med til dagens ret (så er den del gratis, som på hjemmesiden) |
| `ref` | valgfri, men anbefalet: et id for opkaldet. Sendes samme `ref` to gange (fx efter en timeout), oprettes bestillingen **kun én gang**, og svaret får `"gentaget": true` |

Priserne kommer **kun** fra Spiis' menukort – send aldrig priser. Ved take-away
lægges emballage til automatisk (10 kr. pr. ret, ikke drikkevarer og dip), præcis
som på hjemmesiden.

Svar ved succes:

```json
{
  "ok": true,
  "ref": "callster-opkald-8f2a91",
  "dato": "2026-12-07", "tid": "17:30", "type": "togo",
  "varer": [
    { "name": "Smash-burger", "qty": 2, "price": 95, "kind": "menu", "cat": "Burgere" },
    { "name": "Panini", "qty": 1, "price": 75, "kind": "menu", "cat": "Burgere", "valg": "Kylling og pesto" },
    { "name": "Sodavand", "qty": 2, "price": 25, "kind": "menu", "cat": "Drikkevarer" },
    { "name": "Emballage (to-go)", "qty": 3, "price": 10, "kind": "emballage", "cat": "Emballage" }
  ],
  "total": 345,
  "total_er_komplet": true,
  "besked": "Bestillingen er modtaget: 2 × Smash-burger, 1 × Panini (Kylling og pesto), 2 × Sodavand til take-away mandag d. 7. december kl. 17:30. I alt 345 kr. (inkl. 30 kr. emballage)"
}
```

`total_er_komplet: false` betyder, at en vare ikke har en pris i menukortet – så
siger `besked` "Prisen på en af varerne oplyses i caféen".

Ukendt vare (intet bliver oprettet):

```json
{ "ok": false, "reason": "ukendt-vare", "navn": "smashburgr",
  "forslag": ["Smash-burger"],
  "besked": "Vi kan ikke finde \"smashburgr\" på kortet den dag. Mente du: Smash-burger?" }
```

---

### 3) `callster_find_bestillinger` – find en bestilling

Mindst ét af felterne skal med. Telefonnummeret sammenlignes på de sidste 8 cifre,
så `+45 40 11 22 33`, `0045 40112233` og `40 11 22 33` er det samme.

```json
{ "p_telefon": "40 11 22 33", "p_dato": "2026-12-07" }
```

Svar (højst 20, nyeste dato først):

```json
{
  "ok": true,
  "antal": 1,
  "besked": "Fandt 1 bestilling.",
  "bestillinger": [
    {
      "dato": "2026-12-07", "dato_tekst": "mandag d. 7. december", "tid": "17:30",
      "type": "togo", "navn": "Ole Jensen", "telefon_slutter_paa": "33",
      "varer": [ { "navn": "Smash-burger", "antal": 2 } ],
      "personer": null,
      "status": "ny", "status_tekst": "Modtaget – køkkenet har den",
      "bestilt_via": "telefon (Callster)",
      "oprettet": "2026-11-30T16:54:05+00:00"
    }
  ]
}
```

`status`: `ny` = modtaget, køkkenet har den · `haandteret` = færdig · `udeblevet` =
markeret som ikke afhentet. En bestilling, køkkenet har slettet, findes ikke længere.

Fortrolighed: læs kun en bestilling op for den, der ringer, når navn eller
telefonnummer passer. Sig aldrig andre kunders navne eller bestillinger højt.

---

## Alle grunde (`reason`) – og hvad AI'en skal sige

AI'en kan altid bare sige `besked`. Tabellen er til at forstå, hvad der skete.

| `reason` | Hvad betyder det | Hvad AI'en gør / siger |
|---|---|---|
| `ugyldig nøgle` (HTTP 401) | Nøglen mangler, er forkert eller slettet | "Jeg kan ikke tage imod bestillinger lige nu – ring direkte til Spiis på 93 99 58 58." |
| `ugyldig-forespoergsel` | Body er ikke `{"p": {...}}` | Teknisk fejl hos Callster – ret kaldet |
| `dato-mangler` | Ingen/ugyldig dato | Spørg hvilken dag |
| `tid-mangler` | Intet/ugyldigt klokkeslæt | Spørg hvilket tidspunkt |
| `type` | Hverken take-away eller spis her | "Skal det være med hjem, eller spiser I her?" |
| `mangler-navn` | Intet navn | Spørg om navnet |
| `telefon` | Telefonnummer ser forkert ud | Spørg om nummeret igen |
| `personer` | Spis her uden antal personer | "Hvor mange bliver I?" |
| `ingen-varer` | Ingen varer | Spørg hvad de vil have |
| `for-mange-varer` | Over 40 forskellige linjer | Bed dem ringe direkte / dele bestillingen |
| `antal-ugyldigt` | Antal ikke et helt tal 1–50 | Spørg om antallet igen |
| `dato` | Datoen er passeret | Foreslå i dag eller en anden dag |
| `for-langt-frem` | Mere end 14 dage frem | "Vi tager kun imod bestillinger to uger frem." |
| `pauset` | Køkkenet har sat online bestilling på pause | "Vi kan desværre ikke tage imod bestillinger lige nu – prøv igen lidt senere." |
| `lukket` | Lukket dag (fx privat arrangement) | Foreslå en anden dag |
| `ferie` | Ferie/lukkeperiode | Sig hvornår der åbnes igen (står i `besked`) |
| `lukket-ugedag` | Spiis har lukket den ugedag | Foreslå en anden dag |
| `ingen-online-bestilling` | Ugedagen tager ikke imod forudbestilling (fx weekend) | "Den dag kan man ikke bestille på forhånd, men I er velkomne til at komme forbi." |
| `type-lukket` | Kun den ene måde er åben den dag | Tilbyd den anden måde (står i `besked`) |
| `for-sent` | Ikke flere tider i dag | Foreslå i morgen |
| `ingen-tider` | Ingen bestillingstider den dag | Foreslå en anden dag |
| `tid` | Tiden kan ikke vælges | Læs et par af `ledige_tider` op og lad kunden vælge |
| `forbi` | Tiden er under 20 min. ude i fremtiden | Foreslå en senere tid |
| `ukendt-vare` | Navnet findes ikke på kortet den dag | Spørg om de mente en af `forslag`, ellers nævn hvad der er |
| `vaelg` | Varen fås i flere udgaver, og ingen er valgt | Spørg hvilken af `muligheder` |
| `ukendt-valg` | Udgaven findes ikke | Nævn `muligheder` |
| `mangler-pris` | Dagens ret har ingen pris i admin endnu | "Den kan desværre ikke bestilles i dag" – tilbyd menukortet |
| `udsolgt` | Varen (`item`) er udsolgt | Sig det og foreslå noget andet |
| `antal` | Der er kun `remaining` tilbage af `item` | Tilbyd det antal der er |
| `afvist` | Databasen sagde nej uden nærmere grund | "Det gik desværre ikke igennem – ring direkte til Spiis på 93 99 58 58." |
| `mangler-soegning` (find) | Hverken telefon eller dato | Spørg om telefonnummeret |
| `telefon` (find) | Under 8 cifre | Spørg om hele nummeret |

Forslag til AI'ens arbejdsgang:
1. Kald `callster_info` for den dag, kunden nævner.
2. Hjælp kunden med at vælge fra `dagens_retter` og `menukort`, en `type` og en af `ledige_tider`.
3. Gentag bestillingen og prisen for kunden, og kald så `callster_opret_bestilling` med et `ref` for opkaldet.
4. Læs `besked` op. Ved `ok: false`: følg tabellen og prøv igen med rettede oplysninger.
