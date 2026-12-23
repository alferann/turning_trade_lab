# Turning Trade Lab

*English version below.*

Études tierces pour [Turning Trade](https://turningtrade.com), le terminal de trading de futures : des indicateurs qui se chargent dans les graphes en bougies et en footprint par le système d'extensions de la plateforme. Chaque étude passe en anglais quand Turning Trade est réglé en anglais.

> Projet personnel, sans lien avec l'éditeur de Turning Trade. Les études aident à lire le marché ; ce ne sont pas des conseils d'investissement, elles ne sont pas parfaites et ne remplacent jamais votre jugement.

## Études

| Étude | Fichier | En bref | Prise en main |
|---|---|---|---|
| VWAP Pro | `extensions/vwap_pro.js` | VWAP ancré sur la séance US, Asie ou Europe, le jour, la semaine ou le mois ; jusqu'à six écarts-types libres ; six instances à superposer | [`docs/vwap_pro.md`](docs/vwap_pro.md) |
| Points pivots | `extensions/pivots.js` | PP, R1 à R3, S1 à S3 journaliers, hebdomadaires et mensuels ; formule classique, Fibonacci, Camarilla, Woodie ou DeMark | [`docs/pivots.md`](docs/pivots.md) |
| Divergences CVD | `extensions/cvd_div.js` | Divergences entre le prix et le delta cumulé (UE, UA, DE, DA), suivies jusqu'à confirmation ou cassure, avec notifications ; volet CVD dans le même fichier | [`docs/divergences_cvd.md`](docs/divergences_cvd.md) |
| POC par barre | `extensions/poc_barre.js` | Le prix le plus échangé de chaque barre, en trait sur la largeur du corps de la bougie ; une couleur ou teinté par le delta | [`docs/poc_barre.md`](docs/poc_barre.md) |
| Profil de volume par période | `extensions/profil_periode.js` | Profil de volume de la séance, d'une séance US, Asie ou Europe, de la semaine ou du mois ; acheteurs et vendeurs empilés, POC, VAH et VAL, périodes précédentes ; quatre instances à superposer | [`docs/profil_periode.md`](docs/profil_periode.md) |
| Hauts et bas des sessions précédentes | `extensions/niveaux_sessions.js` | Haut et bas de la dernière session close de Tokyo, Londres, New York et de la clôture, prolongés jusqu'au premier toucher ou à la première clôture au-delà ; notifications au choix | [`docs/niveaux_sessions.md`](docs/niveaux_sessions.md) |
| Confluence Scanner | `extensions/confluence.js` | VWAP, profils de volume et TPO, pivots, veille, ouvertures et plages calculés sur le graphe, regroupés par proximité et notés ; les zones s'allument quand le prix approche | [`docs/confluence.md`](docs/confluence.md) |
| Composite de volume | `extensions/composites.js` | Profil de volume roulant des N dernières séances, celui du Volume composite de Turning Trade, sur le Market Profile, les bougies et le footprint ; quatre instances à poser côte à côte (par exemple 30 séances au bord droit, 14 à sa gauche) | [`docs/composites.md`](docs/composites.md) |
| Bougies hors bande VWAP | `extensions/bougies_vwap.js` | Cache les bougies qui touchent la bande entre deux écarts-types de la VWAP journalière ou RTH ; notification à chaque clôture au-delà d'un écart choisi, VWAP comprise | [`docs/bougies_vwap.md`](docs/bougies_vwap.md) |
| Ligne à distance du prix | `extensions/ligne_distance.js` | Un trait horizontal à une distance choisie du dernier prix, en ticks ou en points, au-dessus, en dessous ou les deux, du bord droit jusqu'à la bougie visible la plus récente qui le touche, mèche comprise | [`docs/ligne_distance.md`](docs/ligne_distance.md) |
| Niveaux de single prints | `extensions/single_prints_niveaux.js` | Niveaux 0, 25, 50, 75 et 100 % des zones de single prints des séances closes, depuis le bord d'entrée ; chaque trait s'arrête à la première mèche qui le touche, ou au premier profil qui le recroise sur le Market Profile | [`docs/single_prints_niveaux.md`](docs/single_prints_niveaux.md) |
| Boîtes de sessions | `extensions/boites_sessions.js` | Chaque session du monde de TT (Tokyo, Londres, New York, clôture) dans une boîte de son haut à son bas, à sa couleur ; en option nom, ouverture et clôture, amplitude en ticks et VWAP de session | [`docs/boites_sessions.md`](docs/boites_sessions.md) |
| Ouverture et clôture du jour | `extensions/ouverture_cloture.js` | Ouverture de la séance du jour et clôture de la séance précédente (celle du jour une fois close), ETH ou RTH, jusqu'au bord droit | [`docs/ouverture_cloture.md`](docs/ouverture_cloture.md) |
| Flux de moyennes mobiles | `extensions/flux_mm.js` | Moyenne rapide et lente des clôtures (simple, exponentielle ou pondérée), traits et zone entre elles en vert quand la rapide est au-dessus, en rouge sinon | [`docs/flux_mm.md`](docs/flux_mm.md) |
| Zones d'offre et de demande | `extensions/zones_offre_demande.js` | Zones d'offre et de demande, modèle base + départ ou blocs d'ordres façon LuxAlgo, cherchées sur une unité plus fine que le graphe (auto, fixe ou plusieurs superposées), prolongées jusqu'à leur cassure, atténuées une fois testées | [`docs/zones_offre_demande.md`](docs/zones_offre_demande.md) |
| VWAP précédent | `extensions/vwap_precedent.js` | VWAP de la séance, de la semaine et du mois précédents (pdVWAP, pwVWAP, pmVWAP), en traits horizontaux sur la période en cours ; masqué si la période précédente est incomplète | [`docs/vwap_precedent.md`](docs/vwap_precedent.md) |

## Installer

1. Copier le fichier de l'étude dans le dossier d'extensions de Turning Trade, sous Linux `~/.local/share/TurningTrade/extensions/` :
   ```bash
   cp extensions/vwap_pro.js ~/.local/share/TurningTrade/extensions/
   ```
   Le chemin exact sur votre machine est le champ `dossier` de `curl -s http://127.0.0.1:8765/api/ext/liste`, Turning Trade ouvert.
2. Redémarrer Turning Trade, ou ouvrir l'Éditeur d'études et « Enregistrer » le fichier : la plateforme ne lit les extensions qu'à l'ouverture des graphes.
3. Cocher l'étude dans le panneau d'études du graphe. Les réglages sont mémorisés par étude et par type de graphe, et survivent aux mises à jour du fichier.

## Tester

Chaque étude a un banc Node (testé avec Node.js 26) qui la rejoue sur des barres ES réelles archivées par Turning Trade (`_footprint_db_rec_ES.json` dans son dossier de données ; `TT_DATA` pour en changer). Les bancs lisent aussi des modules de Turning Trade dans son dossier d'installation, dont son calendrier de marché (`TT_PAYLOAD` pour en changer).

```bash
node tests/vwap_pro_test.mjs
node tests/pivots_test.mjs
node tests/cvd_div_test.mjs
node tests/poc_barre_test.mjs
node tests/profil_periode_test.mjs
node tests/confluence_test.mjs
node tests/composites_test.mjs
node tests/bougies_vwap_test.mjs
node tests/ligne_distance_test.mjs
node tests/single_prints_niveaux_test.mjs
node tests/boites_sessions_test.mjs
node tests/ouverture_cloture_test.mjs
node tests/flux_mm_test.mjs
node tests/zones_offre_demande_test.mjs
node tests/niveaux_sessions_test.mjs   # charge aussi les sessions du monde de Turning Trade (TT_PAYLOAD)
node tests/i18n_test.mjs   # anglais de toutes les études, comparé au dictionnaire de Turning Trade (TT_PAYLOAD)
```

## Branches

`main` porte les études publiées. `dev` est le labo : d'autres études, en cours d'écriture ou d'essai.

## Licence

[CC BY-NC 4.0](LICENSE) : partage et adaptation libres avec attribution, sans usage commercial.

---

# Turning Trade Lab

Third-party studies for [Turning Trade](https://turningtrade.com), the futures trading terminal: indicators loaded into candlestick and footprint charts through the platform's extension system. Every study switches to English when Turning Trade is set to English.

> Personal project, not affiliated with the publisher of Turning Trade. The studies help read the market; they are not investment advice, they are not perfect and never replace your own judgment.

## Studies

| Study | File | In short | Getting started |
|---|---|---|---|
| VWAP Pro | `extensions/vwap_pro.js` | VWAP anchored on the US, Asian or European session, the day, the week or the month; up to six free standard deviations; six instances to stack | [`docs/vwap_pro.md`](docs/vwap_pro.md) |
| Pivot Points | `extensions/pivots.js` | Daily, weekly and monthly PP, R1 to R3, S1 to S3; classic, Fibonacci, Camarilla, Woodie or DeMark formula | [`docs/pivots.md`](docs/pivots.md) |
| CVD Divergences | `extensions/cvd_div.js` | Divergences between price and cumulative delta (UE, UA, DE, DA), tracked until confirmed or broken, with notifications; CVD pane in the same file | [`docs/divergences_cvd.md`](docs/divergences_cvd.md) |
| Bar POC | `extensions/poc_barre.js` | The most traded price of each bar, as a line across the candle body; one color or tinted by the delta | [`docs/poc_barre.md`](docs/poc_barre.md) |
| Period Volume Profile | `extensions/profil_periode.js` | Volume profile of the session, a US, Asian or European session, the week or the month; buyers and sellers stacked, POC, VAH and VAL, previous periods; four instances to stack | [`docs/profil_periode.md`](docs/profil_periode.md) |
| Previous Session Highs and Lows | `extensions/niveaux_sessions.js` | High and low of the last closed Tokyo, London, New York and close session, extended until the first touch or the first close beyond; optional notifications | [`docs/niveaux_sessions.md`](docs/niveaux_sessions.md) |
| Confluence Scanner | `extensions/confluence.js` | VWAP, volume and TPO profiles, pivots, previous session, opens and ranges computed on the chart, grouped by proximity and scored; zones light up as price approaches | [`docs/confluence.md`](docs/confluence.md) |
| Volume Composite | `extensions/composites.js` | Rolling volume profile of the last N sessions, the one behind Turning Trade's Volume composite, on the Market Profile, candles and footprint; four instances to set side by side (for instance 30 sessions at the right edge, 14 next to it) | [`docs/composites.md`](docs/composites.md) |
| Candles Outside VWAP Band | `extensions/bougies_vwap.js` | Hides the candles that touch the band between two standard deviations of the daily or RTH VWAP; a notification on every close beyond a chosen deviation, the VWAP included | [`docs/bougies_vwap.md`](docs/bougies_vwap.md) |
| Price Offset Line | `extensions/ligne_distance.js` | A horizontal line at a chosen distance from the last price, in ticks or points, above, below or both, from the right edge to the most recent visible candle that touches it, wick included | [`docs/ligne_distance.md`](docs/ligne_distance.md) |
| Single Print Levels | `extensions/single_prints_niveaux.js` | 0, 25, 50, 75 and 100% levels of the single print zones of closed sessions, from the entry edge; each line stops at the first wick that touches it, or at the first profile that crosses it on the Market Profile | [`docs/single_prints_niveaux.md`](docs/single_prints_niveaux.md) |
| Session Boxes | `extensions/boites_sessions.js` | Each of TT's world sessions (Tokyo, London, New York, close) in a box from its high to its low, in its colour; optional name, open and close, range in ticks and session VWAP | [`docs/boites_sessions.md`](docs/boites_sessions.md) |
| Daily Open/Close | `extensions/ouverture_cloture.js` | Open of the day's session and close of the previous one (the day's own once closed), ETH or RTH, to the right edge | [`docs/ouverture_cloture.md`](docs/ouverture_cloture.md) |
| Moving Average Flow | `extensions/flux_mm.js` | Fast and slow moving averages of the closes (simple, exponential or weighted), lines and the zone between them green when the fast one is above, red otherwise | [`docs/flux_mm.md`](docs/flux_mm.md) |
| Supply & Demand Zones | `extensions/zones_offre_demande.js` | Supply and demand zones, base + departure model or LuxAlgo-style order blocks, searched on a finer timeframe than the chart (auto, fixed or several stacked), extended until broken, dimmed once tested | [`docs/zones_offre_demande.md`](docs/zones_offre_demande.md) |
| Prior VWAP | `extensions/vwap_precedent.js` | VWAP of the previous session, week and month (pdVWAP, pwVWAP, pmVWAP), as horizontal lines over the current period; hidden when the previous period is incomplete | [`docs/vwap_precedent.md`](docs/vwap_precedent.md) |

The getting-started guides are in French first, then in English.

## Install

1. Copy the study file into Turning Trade's extensions folder, on Linux `~/.local/share/TurningTrade/extensions/`:
   ```bash
   cp extensions/vwap_pro.js ~/.local/share/TurningTrade/extensions/
   ```
   The exact path on your machine is the `dossier` field of `curl -s http://127.0.0.1:8765/api/ext/liste`, with Turning Trade running.
2. Restart Turning Trade, or open the Study editor and save the file: the platform only reads extensions when charts open.
3. Tick the study in the chart's study panel. Settings are remembered per study and per chart type, and survive file updates.

## Test

Each study has a Node bench (tested with Node.js 26) that replays it on real ES bars archived by Turning Trade (`_footprint_db_rec_ES.json` in its data folder; `TT_DATA` to change it). The benches also read Turning Trade modules from its install folder, its market calendar among them (`TT_PAYLOAD` to change it).

```bash
node tests/vwap_pro_test.mjs
node tests/pivots_test.mjs
node tests/cvd_div_test.mjs
node tests/poc_barre_test.mjs
node tests/profil_periode_test.mjs
node tests/confluence_test.mjs
node tests/composites_test.mjs
node tests/bougies_vwap_test.mjs
node tests/ligne_distance_test.mjs
node tests/single_prints_niveaux_test.mjs
node tests/boites_sessions_test.mjs
node tests/ouverture_cloture_test.mjs
node tests/flux_mm_test.mjs
node tests/zones_offre_demande_test.mjs
node tests/niveaux_sessions_test.mjs   # also loads Turning Trade's world sessions (TT_PAYLOAD)
node tests/i18n_test.mjs   # English of every study, checked against Turning Trade's dictionary (TT_PAYLOAD)
```

## Branches

`main` holds the published studies. `dev` is the lab: other studies, being written or tried out.

## License

[CC BY-NC 4.0](LICENSE): free to share and adapt with attribution, no commercial use.
