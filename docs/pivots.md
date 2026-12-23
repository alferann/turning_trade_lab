# Points pivots Pro · prise en main

*English version below.*

> **Avertissement.** Cette étude est un outil en évolution permanente : elle n'est pas parfaite, ses valeurs dépendent des barres chargées dans le graphe. Elle ne remplace en aucun cas votre propre jugement ni votre lecture visuelle du graphe. Elle propose, vous décidez.

## En deux mots

Les points pivots journaliers, hebdomadaires et mensuels, chacun allumé ou éteint par sa case à cocher et tracé dans sa couleur. Chaque période porte les pivots tirés de la période précédente, tracés en marches sur ses propres barres : on relit l'historique comme il se présentait en séance. Cinq formules au choix : classique, Fibonacci, Camarilla, Woodie, DeMark.

Turning Trade 1.0 livre sa propre étude « Points pivots » (une période et trois variantes par instance). Celle-ci s'appelle « Points pivots Pro », range ses niveaux dans la famille Niveaux et reprend les libellés, options et défauts des réglages qu'elle partage avec celle de TT : variante, nombre de résistances et supports, étiquettes dans la gouttière, épaisseur. Pour les variantes communes, les niveaux sont les mêmes, posés au pas de l'instrument.

## Un peu de maths

H, L, C et O sont le haut, le bas, la clôture et l'ouverture de la période précédente : la séance de la veille, la semaine ISO précédente (lundi à vendredi) ou le mois civil précédent.

| Formule | PP | Résistances et supports |
|---|---|---|
| Classique | (H + L + C) / 3 | R1 = 2 PP − L, S1 = 2 PP − H ; R2/S2 = PP ± (H − L) ; R3 = H + 2 (PP − L), S3 = L − 2 (H − PP) |
| Fibonacci | (H + L + C) / 3 | R/S = PP ± 0,382, 0,618 et 1 × (H − L) |
| Camarilla | (H + L + C) / 3, en repère | R/S = C ± 1,1 × (H − L) / 12, / 6 et / 4 |
| Woodie | (H + L + 2 C) / 4 | comme la classique, avec ce PP |
| DeMark | X / 4 | X = H + 2L + C si C < O, 2H + L + C si C > O, H + L + 2C sinon ; R1 = X/2 − L, S1 = X/2 − H, pas de R2, R3 |

Sur un graphe ETH, la séance va de 18:00 à 17:00 New York. La case « Calcul sur RTH seul » ne lit que les barres de 09:30 à 16:00, pour des pivots tirés du marché régulier.

## À quoi ça sert

Les pivots sont des niveaux de référence calculés de la même façon par beaucoup d'intervenants, ce qui leur donne une part de réalisation automatique. Le PP sert de point d'équilibre : un prix qui s'installe au-dessus penche à l'achat, en dessous à la vente. R1 et S1 sont les premières zones de réaction ou cibles, R2/S2 et R3/S3 ne sont atteints que les jours de tendance. Un pivot journalier qui tombe sur un pivot hebdomadaire ou mensuel pèse plus lourd qu'un niveau isolé. La Camarilla, resserrée autour de la clôture, se lit plutôt en retour à la moyenne.

Ce que ça change pour la décision : des niveaux connus d'avance pour placer cibles, stops et zones d'attente, et un repère simple du camp qui contrôle la séance. Un niveau ne vaut que par la réaction du prix quand il l'atteint.

## Lire le graphe

- **Segments horizontaux**, un par niveau et par période, sur les barres de la période. La période en cours se prolonge jusqu'au bord droit.
- **PP une fois et demie plus épais** que les résistances et supports, tous dans la couleur et l'opacité de la période, étiquettes comprises. Chaque niveau est arrondi au pas de l'instrument.
- **Étiquettes dans la gouttière** des prix, pour la période en cours de chaque type.
- **Étiquettes sur le graphe** au début de chaque segment : `PP`, `R1`… pour le journalier, `wPP`, `wR1`… pour l'hebdomadaire, `mPP`, `mR1`… pour le mensuel.
- Le mensuel se dessine sous l'hebdomadaire, lui-même sous le journalier.

## Configurer

Les réglages généraux, puis une sous-section par période ouverte par sa case à cocher, suivie d'un filet.

| Réglage | Rôle | Défaut |
|---|---|---|
| Variante | Classique, Fibonacci, Camarilla, Woodie, DeMark | classique |
| Résistances et supports | R1 et S1, R1 à R2 et S1 à S2, ou R1 à R3 et S1 à S3 (DeMark n'a que R1 et S1) | R1 à R3, S1 à S3 |
| Calcul sur RTH seul (graphe ETH) | H, L, C et O de la période précédente lus sur 09:30–16:00 New York seulement | décochée |
| Étiquettes dans la gouttière | Noms des niveaux de la période en cours dans la gouttière des prix | cochée |
| Étiquettes sur le graphe | Noms des niveaux au début des segments | cochée |
| Épaisseur | Épaisseur des résistances et supports, de 0,5 à 3 ; le PP fait une fois et demie | 1 |
| **Pivots journaliers** | Case à cocher : affiche ou masque les pivots de la séance | cochée |
| Couleur | Couleur des pivots journaliers | bleu |
| Opacité | Opacité des traits et étiquettes des pivots journaliers, de 0,05 à 1 | 1 |
| **Pivots hebdomadaires** | Case à cocher : affiche ou masque les pivots de la semaine | cochée |
| Couleur | Couleur des pivots hebdomadaires | orange |
| Opacité | Opacité des traits et étiquettes des pivots hebdomadaires, de 0,05 à 1 | 1 |
| **Pivots mensuels** | Case à cocher : affiche ou masque les pivots du mois | cochée |
| Couleur | Couleur des pivots mensuels | rose |
| Opacité | Opacité des traits et étiquettes des pivots mensuels, de 0,05 à 1 | 1 |

### Limites connues

- **Période précédente complétée par les fichiers.** Une semaine ou un mois ne donne de pivots qu'à celui qui le suit immédiatement, et seulement s'il est entier : une séance pour chacun de ses jours ouvrés, du premier au dernier. Ce que le graphe ne tient pas (un graphe en ticks ne garde que ses dernières séances) se lit dans le fichier minute des bougies, vingt-quatre séances glissantes, puis, pour les jours plus anciens, dans l'archive minute par jour du hub, qui remonte à fin août 2026 : la veille, la semaine ou le mois qui précède la première période du graphe, et les jours qui manquent à cette première période. Les pivots apparaissent une fois les fichiers lus, quelques images après l'ouverture. Un jour absent de ces fichiers, ou qui ne va pas jusqu'à la clôture à quelques minutes près, masque la période. Sur un graphe RTH, le jour lu dans l'archive est ramené à 09:30–16:00.
- **Veille incomplète ou manquante, pivots masqués.** Les pivots d'une séance ne sont tracés que si la séance précédente est celle du jour ouvré d'avant et qu'elle est chargée de sa première heure jusqu'à moins de 4 h de sa fin (une clôture anticipée de jour férié passe ; avec « Calcul sur RTH seul », c'est la fenêtre 09:30–16:00 qui doit être couverte). Cela arrive avec un historique qui commence en pleine séance, sur un graphe en ticks dont l'historique se charge encore, ou quand un jour manque entre deux séances chargées (journée absente de l'historique, que TT la comble par un blanc ou non) : les pivots apparaissent dès que la veille est là et complète. Une semaine ou un mois qui contient une séance incomplète ou un jour manquant ne donne pas non plus de pivots à la période suivante.
- Les fermetures complètes du CME (Jour de l'An, Vendredi saint, Noël, reports compris) viennent du calendrier de Turning Trade et ne comptent pas comme des jours manquants ; les fériés à séance écourtée gardent leur séance. Le lundi après le Vendredi saint garde les pivots du jeudi, et la semaine de quatre séances donne les siens.
- Le footprint ne date pas ses barres : seuls les pivots journaliers y sont tracés. Une veille manquante s'y reconnaît à la date de séance que TT attache à chaque barre du footprint ; une version de TT qui ne la poserait plus ferait prendre la dernière séance chargée pour la veille.
- Pas de R4/S4 en Camarilla, pas de points médians.

---

# Pivot Points Pro · getting started

> **Disclaimer.** This study is a work in constant progress: it is not perfect, its values depend on the bars loaded in the chart. It never replaces your own judgment or your visual reading of the chart. It suggests, you decide.

## In short

Daily, weekly and monthly pivot points, each turned on or off by its checkbox and drawn in its own colour. Each period carries the pivots derived from the previous period, drawn as steps over its own bars: history reads as it looked live. Five formulas to choose from: classic, Fibonacci, Camarilla, Woodie, DeMark.

Turning Trade 1.0 ships its own "Pivot points" study (one period and three variants per instance). This one is called "Pivot Points Pro", sits in the Levels family and uses the same labels, options and defaults for the settings it shares with TT's: variant, number of resistances and supports, tags in the price gutter, thickness. For the shared variants, levels are the same, set on the instrument's tick.

## A bit of math

H, L, C and O are the high, low, close and open of the previous period: the previous session, the previous ISO week (Monday to Friday) or the previous calendar month.

| Formula | PP | Resistances and supports |
|---|---|---|
| Classic | (H + L + C) / 3 | R1 = 2 PP − L, S1 = 2 PP − H; R2/S2 = PP ± (H − L); R3 = H + 2 (PP − L), S3 = L − 2 (H − PP) |
| Fibonacci | (H + L + C) / 3 | R/S = PP ± 0.382, 0.618 and 1 × (H − L) |
| Camarilla | (H + L + C) / 3, as a reference | R/S = C ± 1.1 × (H − L) / 12, / 6 and / 4 |
| Woodie | (H + L + 2 C) / 4 | as classic, with this PP |
| DeMark | X / 4 | X = H + 2L + C if C < O, 2H + L + C if C > O, H + L + 2C otherwise; R1 = X/2 − L, S1 = X/2 − H, no R2, R3 |

On an ETH chart, the session runs from 18:00 to 17:00 New York. The "Computed on RTH only" box reads only the 09:30 to 16:00 bars, for pivots derived from the regular market.

## What it is for

Pivots are reference levels computed the same way by many participants, which makes them partly self-fulfilling. The PP is a balance point: price settling above it leans long, below it leans short. R1 and S1 are the first reaction zones or targets; R2/S2 and R3/S3 are only reached on trend days. A daily pivot sitting on a weekly or monthly one weighs more than an isolated level. Camarilla, tight around the close, reads rather as mean reversion.

What it changes for the decision: levels known in advance to place targets, stops and waiting zones, and a simple read of which side controls the session. A level is only worth the price reaction when it gets there.

## Reading the chart

- **Horizontal segments**, one per level and period, over the period's bars. The current period extends to the right edge.
- **PP one and a half times thicker** than resistances and supports, all in the period's colour and opacity, labels included. Each level is rounded to the instrument's tick.
- **Tags in the price gutter** for the current period of each type.
- **Labels on the chart** at the start of each segment: `PP`, `R1`… for daily, `wPP`, `wR1`… for weekly, `mPP`, `mR1`… for monthly.
- Monthly is drawn under weekly, itself under daily.

## Settings

General settings, then one sub-section per period opened by its checkbox, followed by a rule. Labels below are those shown when Turning Trade is set to English.

| Setting | Role | Default |
|---|---|---|
| Variant | Classic, Fibonacci, Camarilla, Woodie, DeMark | classic |
| Resistances and supports | R1 and S1, R1 to R2 and S1 to S2, or R1 to R3 and S1 to S3 (DeMark has only R1 and S1) | R1 to R3, S1 to S3 |
| Computed on RTH only (ETH chart) | H, L, C and O of the previous period read on 09:30–16:00 New York only | unchecked |
| Tags in the price gutter | Level names of the current period in the price gutter | checked |
| Labels on the chart | Level names at the start of segments | checked |
| Thickness | Thickness of resistances and supports, from 0.5 to 3; the PP is one and a half times that | 1 |
| **Daily pivots** | Checkbox: shows or hides the session pivots | checked |
| Color | Colour of the daily pivots | blue |
| Opacity | Opacity of the daily pivots lines and labels, from 0.05 to 1 | 1 |
| **Weekly pivots** | Checkbox: shows or hides the week pivots | checked |
| Color | Colour of the weekly pivots | orange |
| Opacity | Opacity of the weekly pivots lines and labels, from 0.05 to 1 | 1 |
| **Monthly pivots** | Checkbox: shows or hides the month pivots | checked |
| Color | Colour of the monthly pivots | pink |
| Opacity | Opacity of the monthly pivots lines and labels, from 0.05 to 1 | 1 |

### Known limits

- **Previous period completed from the files.** A week or month only gives pivots to the one right after it, and only if it is whole: one session for each of its weekdays, from the first to the last. What the chart does not hold (a tick chart keeps only its last sessions) is read from the candles' minute file, twenty-four rolling sessions, then, for older days, from the hub's per-day minute archive, which goes back to late August 2026: the previous day, week or month before the chart's first period, and the days missing from that first period. The pivots show once the files are read, a few frames after the chart opens. A day missing from those files, or not reaching the close within a few minutes, hides the period. On an RTH chart, the day read from the archive is cut to 09:30–16:00.
- **Incomplete or missing previous session, pivots hidden.** A session's pivots are drawn only if the previous session is the previous weekday's and is loaded from its first hour to less than 4 h before its end (an early holiday close still counts; with "Computed on RTH only", the 09:30–16:00 window must be covered). This happens with a history starting mid-session, on a tick chart whose history is still loading, or when a day is missing between two loaded sessions (a day absent from the history, whether TT fills it with a blank or not): the pivots show as soon as the previous session is there and complete. A week or month holding an incomplete session or a missing day gives no pivots to the next period either.
- Full CME closures (New Year's Day, Good Friday, Christmas, observed days included) come from Turning Trade's calendar and do not count as missing days; holidays with a shortened session keep their session. The Monday after Good Friday keeps Thursday's pivots, and the four-session week gives its own.
- The footprint does not date its bars: only daily pivots are drawn there. A missing previous session is recognised there by the session date TT attaches to each footprint bar; a TT version that no longer set it would make the last loaded session stand in for the previous one.
- No Camarilla R4/S4, no midpoints.
