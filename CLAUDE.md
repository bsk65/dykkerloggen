# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Projekt

Dykkerloggen er en dansksproget PWA (DA/EN) til at logge dyk: samme felter som SSI's logbog (my.divessi.com), placering af dykkersteder på kort (inkl. "Jeg er her" via GPS), beregning af luftforbrug, en 3D-globus med alle dykkersteder, et billede af siden fra den gamle papir-logbog på hvert dyk og en profil med billeder af dykkercertifikater. Bygget efter samme standard som søsterprojektet `../Rejseappen`.

**Stack:** React 19 + TypeScript (strict) + Vite + Firebase 12 (Auth, Firestore, Storage, Hosting) + MapLibre GL 6 (kort og globus) + vite-plugin-pwa + Vitest.

**Firebase-projekt:** `dykkerloggen` (Firestore i `eur3`). Hosting: `https://dykkerloggen.web.app`. Firebase-konfigurationen ligger i `.env` (ikke i git) — se `.env.example`; værdierne hentes med `firebase apps:sdkconfig WEB --project dykkerloggen`.

## Kommandoer

```bash
npm run dev       # Vite dev server
npm run build     # tsc -b && vite build
npm run lint      # ESLint
npm run format    # Prettier
npm test          # Vitest
npm run deploy    # build + firebase deploy --only hosting
firebase deploy --only firestore:rules,storage   # regler
```

## Arkitektur og kodestandard

- **Modulært pr. feature** under `src/features/`: `auth`, `dives`, `sites`, `globe`, `profile`. Hver feature har `components/`, `hooks/`, evt. `logic/`, `types.ts`, `repository.ts`.
- **Kun `repository.ts` kalder Firestore/Storage.** Komponenter bruger hooks; hooks bruger repository-funktioner.
- **Ren logik** (luftforbrug, statistik, steder, formular-konvertering, søgning) i `logic/` som rene funktioner med Vitest-tests (`*.test.ts` ved siden af).
- **Fælles kode** i `src/shared/` (`ui/`, `hooks/`, `api/`, `map/`, `i18n/`, `utils/`) — kun når noget bruges af mere end én feature.
- Ingen fil over ca. 200–300 linjer. Ingen `any`. Ingen inline `style="..."` — al styling i CSS Modules (`Komponent.module.css`). Farver som CSS-variabler i `src/index.css` (marineblåt tema).
- Kør `npm run lint`, `npm run format` og `npm test` før commit.

## Sprog (DA/EN)

**Stående regel:** al brugervendt tekst i både `da` og `en` i `src/shared/i18n/texts/<område>.ts` (`defineTexts`) — aldrig hardcodet. I komponenter: `const { t, locale } = useT()`. Tal/datoer formateres med `locale`. Valglisternes tekster ligger i `texts/options.ts` med nøglen `<liste>_<værdi>` (test i `features/dives/options.test.ts` sikrer, at alle findes).

## Data

| Sted                                            | Indhold                                                                                                                                 |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `users/{uid}/dives/{diveId}`                    | Ét dyk (`DiveData` i `features/dives/types.ts`). Flad struktur, metriske enheder, tomme felter = `null`.                                |
| `users/{uid}`                                   | Profil (`name`, `diverId`).                                                                                                             |
| `users/{uid}/certificates/{certId}`             | Certifikat (`title`, `organization`, `certDate`, `certNumber`, `instructor`, `frontPath`, `backPath`).                                  |
| Storage `users/{uid}/dives/{diveId}/site-*.jpg` | Billede fra dykkerstedet (ét pr. dyk).                                                                                                  |
| Storage `users/{uid}/dives/{diveId}/logbook-*`  | Dokumentationsbilleder (logbogsside, stempel, computerskærm …), op til 8 pr. dyk: `logbook-{ts}-{rnd}.jpg` (fuld størrelse) + `-small.jpg`. Ligger i dykkets `logbookImages: {path, smallPath}[]`. Ældre dokumenter har ét billede i `logbookPagePath`/`logbookPageSmallPath` — `readLogbookImages` læser dem som liste, og felterne slettes ved næste gem (`setLogbookImages`). |
| Storage `users/{uid}/certificates/{certId}/…`   | Certifikatbilleder, `front-{ts}.jpg` / `back-{ts}.jpg`.                                                                                 |

- Kun brugeren selv kan læse/skrive sin sti (`firestore.rules`, `storage.rules`).
- **Valglister** (`features/dives/options.ts`) følger SSI's lister 1:1, så dyk kan importeres fra SSI senere. Vandtype står som standard på **saltvand**.
- **Import af dyk** (Profil → "Importér dyk", `features/dives/logic/importFile.ts`): JSON-fil `{ format: 'dykkerloggen-import', version: 1, dives: DiveData[] }`. Felterne valideres (ukendte valglisteværdier → null), dyk med et `ssiId`, der allerede findes, springes over, og importerede dyk får dokument-id `ssi-<ssiId>`, så de aldrig dubleres. Brugerens 38 SSI-dyk blev 2026-11-12 hentet ud af my.divessi.com og lagt i `import/dyk-fra-ssi.json` — mappen `import/` er gitignored, da den indeholder personlige data. SSI havde ingen billeder på dykkene.
- Dykkersteder er ikke en egen collection — de udledes af dykkene (`groupDivesBySite`, samme navn = samme sted).
- **Offline:** Firestore har `persistentLocalCache`. Dyk-skrivninger afventes ikke (`useSaveDive`), så et dyk kan logges ved vandet uden dækning og sendes senere. Upload af billeder kræver forbindelse.
- **Billeder på telefonen (offline):** logbogsbilledernes lille version (`logbookImages[].smallPath`) og certifikatbillederne gemmes i Cache Storage (`dykkerloggen-offline-billeder`, nøgle = storage-sti) via `shared/api/offlineFiles.ts`. De lægges der ved upload, og `useOfflineCopies` henter manglende kopier, når dyklisten eller Profil åbnes med forbindelse (status vises med `OfflineStatusLine`). `useStorageUrl` viser offline-kopien først og henter kun fra nettet, når der er forbindelse. `navigator.storage.persist()` anmodes ved opstart, så browseren ikke rydder kopierne.
- **Billeder læses via `shared/utils/decodeImage.ts`:** `createImageBitmap` med `imageOrientation` prøves først, ellers et `<img>`. 2026-11-12 nåede brugerens certifikatbilleder aldrig serveren fra telefonen (Storage-mappen var tom, ingen certifikat-dokumenter) — formodentlig fordi telefonens browser ikke kender `imageOrientation`, og fejlbeskeden var for diskret. Gem-fejl vises nu med `SaveFailureMessage` (billede kunne ikke læses / ikke sendes / ikke gemmes + teknisk kode, `shared/utils/saveFailure.ts`). Storage-uploads giver op efter 60 s (`firebase/config.ts`) i stedet for 10 min.
- **Drej billeder:** `ImageField` har ↺/↻-knapper (`shared/utils/rotateImage.ts`), der drejer billedet i browseren og gemmer det som et nyt billede ved Gem. Et allerede gemt billede hentes til det (offline-kopien først); for logbogssider bruges fuld størrelse (`existingFullPath`), så opløsningen bevares.
- **Certifikat i fuld skærm:** tryk på kortet i `CertificateViewer` åbner `CertificateFill` — billedet fylder hele skærmen og drejes automatisk 90°, når kortets og skærmens retning ikke passer (liggende kort på telefon på højkant). Vend for-/bagside med knappen.
- **Logbøger:** der var tidligere en separat "Logbøger"-fane med løse logbogsbilleder (`users/{uid}/logbookScans`). Den blev fjernet 2026-11-12 efter brugerens ønske — i stedet har hvert dyk sine egne dokumentationsbilleder (formularen: "Logbog / stempel", `LogbookImagesField` — flere billeder, hver kan drejes/fjernes; vises øverst på dykkets side og som 📖 i listen). Udvidet 2026-11-12 fra ét til flere billeder, da brugeren dykker med dykkercentre uden egen computer (stempel + computerskærm). `/logboeger` viderestiller til forsiden.
- Billeder formindskes i browseren før upload (`shared/utils/resizeImage.ts`) og gemmes som appens egen kopi — de overlever, at originalen slettes i Google Fotos/på telefonen.
- **Kvælstofberegning (Bühlmann ZHL-16C):** `dives/logic/buhlmann.ts` (ren model: Schreiner-ligning, ceiling med gradient factors, NDL, dekostop for hver 3 m) og `dives/logic/nitrogen.ts` (et logget dyk som firkantet profil på maks. dybde: 18 m/min ned, 9 m/min op, 3 min sikkerhedsstop på 5 m eller beregnede dekostop; bundtid = dyktid − ned/op − stop). Restkvælstof fra dyk inden for 48 t med klokkeslæt regnes med; dyk uden klokkeslæt tælles som "skippedDives". Kun `scuba`/`xr`. Vises i `NitrogenCard` på dykkets side. GF-forvalg (30/70, 40/85 standard, 50/90) gemmes som `gfPreset` på `users/{uid}` og vælges under Profil. Tydeligt mærket "kun til at forstå dykket bagefter, aldrig planlægning" — bevar den advarsel. Lige-på-grænsen (NDL 0 uden nødvendige stop) vises som 0 min til grænsen, ikke som deko.
- **Import fra dykkercomputer (UDDF):** `dives/logic/uddf.ts` læser UDDF med DOMParser (tests bruger `// @vitest-environment jsdom`). Enheder: kelvin→°C, pascal→bar, sekunder; tidspunktet tages som vægur-tid (Shearwater skriver lokal tid med "Z"). `uddfImport.ts` planlægger: dubletter (samme `computerDiveId`), kobling til et allerede logget dyk (samme dato og start inden for 30 min, eller uden klokkeslæt og maks.-dybde ±2 m — kun tomme felter udfyldes) eller nyt dyk (id `uddf-<id>`, næste dyknummer). Profilen ligger i `users/{uid}/dives/{diveId}/profile/data` (parallelle lister t/d/temp/bar/ndl/stop + gas), resumé i dykkets `profile`-felt. `DiveProfileChart` viser den; `NitrogenCard` regner på den rigtige profil, når den findes (`basis: 'profile'`). Afprøvet med en Perdix AI-fil fra Shearwater Cloud (modellen gav samme dekoforpligtelse, 3 m, som computeren).
- **Eksport (UDDF):** Profil → "Eksportér dyk" gemmer alle dyk med profiler i én fil (`dives/logic/uddfExport.ts`). Ud over standardfelterne får hvert dyk et `<dykkerloggen>`-element i eget namespace med hele dykket som JSON, så import i appen genskaber det helt (samme dokument-id, ingen dubletter). Billeder og certifikater er ikke med. Nye felter i `DiveData` kommer automatisk med i eksporten, men skal også tilføjes i `importFile.ts` for at blive læst ind igen.

## Ikke-indlysende

- **Google Fotos:** der linkes ikke til Google Fotos. Photos Library API giver siden 2025 kun adgang til billeder, brugeren vælger, og adresserne udløber efter ca. en time. Derfor kopieres billederne. På Android viser den almindelige filvælger Google Fotos som kilde.
- **Luftforbrug (SAC):** `(start − slut) × flaskevolumen / dyktid / (gns.dybde/10 + 1)`. Mangler gennemsnitsdybden, bruges maks. dybde, og resultatet markeres (`usedMaxDepth`) — det er så for lavt og tæller ikke med i statistikkens gennemsnit.
- **Mætningsgrupper** (dekompression) er planlagt, men ikke bygget. Dato, tidspunkt, dyktid og dybde gemmes allerede, så overfladeintervaller kan beregnes.
- MapLibres worker skal sættes via `shared/map/configureMapLibre.ts` (importeres før kort oprettes) — ellers virker GeoJSON-lag ikke i produktion.
- Kort uden API-nøgle: OpenStreetMap og Esri World Imagery (satellit). Stedopslag via Nominatim (`shared/api/nominatim.ts`): `reverseGeocode` foreslår navn/land/område, når nålen sættes, og `searchPlaces` bruges af søgefeltet over kortet (`PlaceSearch`) til at flyve hen til en by/ø/strand — nålen sættes først, når man trykker på kortet. Der søges kun ved tryk på Søg/Enter (Nominatims regler forbyder søgning pr. tastetryk). Enter i søgefeltet må ikke gemme dykket (feltet ligger i dykkets formular).
