# VWAP précédent · prise en main

*English version below.*

> **Avertissement.** Cette étude est un outil en évolution permanente : elle n'est pas parfaite, ses valeurs dépendent des barres chargées dans le graphe et des fichiers de Turning Trade. Elle ne remplace en aucun cas votre propre jugement ni votre lecture visuelle du graphe. Elle propose, vous décidez.

## En deux mots

Le VWAP final de la séance précédente (pdVWAP), de la semaine précédente (pwVWAP) et du mois précédent (pmVWAP), chacun en ligne horizontale sur les barres de la période qui suit, allumé ou éteint par sa case à cocher et tracé dans sa couleur. Comme les pivots, chaque période porte le niveau tiré de la précédente, en marches sur l'historique : on relit le graphe comme il se présentait en séance. La période en cours se prolonge jusqu'au bord droit.

## Un peu de maths

Le VWAP d'une période est la moyenne des prix pondérée par le volume échangé à chaque prix :

VWAP = Σ (prix × volume) / Σ volume

sur toutes les barres de la période, calculé exactement comme VWAP Pro avec sa source par défaut : le volume par prix du footprint (bid + ask à chaque niveau) quand la barre en a, sinon le prix typique (H + L + C) / 3 multiplié par le volume de la barre. Les barres de comblement d'un jour manquant ne comptent pas. Le niveau tracé est la dernière valeur du VWAP de la période précédente : il tombe sur le dernier point de la courbe DVWAP, wVWAP ou mVWAP de VWAP Pro de cette période, sans arrondi au pas.

La séance est celle du graphe (18:00 à 17:00 New York sur un graphe ETH, 09:30 à 16:00 sur un graphe RTH), comme l'ancrage « Journalier » de VWAP Pro ; la semaine est la semaine ISO (lundi à vendredi), le mois le mois civil, par date de séance.

## À quoi ça sert

Le VWAP d'une période est le prix moyen payé par tous ceux qui ont traité pendant cette période. Au-dessus du VWAP d'hier, les acheteurs d'hier sont en moyenne gagnants et les vendeurs perdants ; au-dessous, l'inverse. Le niveau sert de repère d'équilibre : un retour vers lui est souvent testé, une acceptation au-dessus ou au-dessous dit quel camp a repris la main depuis la veille. Le pwVWAP et le pmVWAP donnent le même repère à l'échelle des intervenants plus lents ; un pdVWAP qui tombe près d'un pwVWAP ou d'un pmVWAP pèse plus lourd.

Ce que ça change pour la décision : un niveau connu dès l'ouverture, pour situer le prix par rapport à la valeur de la période d'avant, placer cibles et stops, ou attendre une réaction. Un niveau ne vaut que par la réaction du prix quand il l'atteint.

## Lire le graphe

- **Segments horizontaux**, un par période, sur les barres de la période. La période en cours va jusqu'au bord droit.
- Chaque segment est dans la couleur et l'opacité de sa période, étiquette comprise.
- **Étiquettes sur le graphe** au début de chaque segment : `pdVWAP`, `pwVWAP`, `pmVWAP`.
- **Étiquettes d'axe** (en option) : le prix et le nom de la période en cours de chaque type, dans la gouttière des prix.
- Le mensuel se dessine sous l'hebdomadaire, lui-même sous le journalier.

## Configurer

Les réglages communs, puis une sous-section par période ouverte par sa case à cocher, suivie d'un filet.

| Réglage | Rôle | Défaut |
|---|---|---|
| Étiquettes sur le graphe | Noms des niveaux au début des segments | cochée |
| Étiquettes d'axe | Prix et nom des niveaux de la période en cours dans la gouttière des prix | décochée |
| Épaisseur | Épaisseur des traits, de 0,5 à 4 | 1,5 |
| **VWAP de la séance précédente** | Case à cocher : affiche ou masque le pdVWAP | cochée |
| Couleur | Couleur du pdVWAP | jaune |
| Opacité | Opacité du trait et de l'étiquette, de 0,05 à 1 | 1 |
| **VWAP de la semaine précédente** | Case à cocher : affiche ou masque le pwVWAP | cochée |
| Couleur | Couleur du pwVWAP | cyan |
| Opacité | Opacité du trait et de l'étiquette, de 0,05 à 1 | 1 |
| **VWAP du mois précédent** | Case à cocher : affiche ou masque le pmVWAP | cochée |
| Couleur | Couleur du pmVWAP | violet |
| Opacité | Opacité du trait et de l'étiquette, de 0,05 à 1 | 1 |

### Limites connues

- **Rien sur une période précédente incomplète.** La séance précédente doit être celle du jour ouvré d'avant et être chargée de sa première heure jusqu'à moins de 4 h de sa fin (une clôture anticipée du CME passe, y compris en 45 min, 2H et 4H). Une semaine ou un mois ne donne de niveau qu'à celui qui le suit immédiatement, et seulement s'il a une séance complète pour chacun de ses jours ouvrés. Un historique qui commence en pleine séance, un graphe en ticks dont l'historique se charge encore, un jour manquant (que TT le comble par un blanc ou non) masquent le niveau qui en dépend.
- **Période précédente complétée par les fichiers.** Ce que le graphe ne tient pas (un graphe en ticks ne garde que ses dernières séances) se lit dans le fichier minute des bougies, vingt-quatre séances glissantes, puis, pour les jours plus anciens, dans l'archive minute par jour du hub, qui remonte à fin août 2026 : la séance, la semaine ou le mois qui précède la première période du graphe, et les jours qui manquent à cette première période. Les niveaux apparaissent une fois les fichiers lus, quelques images après l'ouverture. Un jour absent de ces fichiers, ou qui ne va pas jusqu'à la clôture à quelques minutes près, masque la période.
- Les fermetures complètes du CME (Jour de l'An, Vendredi saint, Noël, reports compris) viennent du calendrier de Turning Trade et ne comptent pas comme des jours manquants : le lundi après le Vendredi saint prend le VWAP du jeudi.
- **Source du prix fixe** : le volume par prix du footprint, sinon (H + L + C) / 3. Un VWAP Pro réglé sur « (H+L+C)/3 × volume » ou « Clôture × volume » donnera une courbe qui ne finit pas au même prix.
- Pas d'écarts-types de la période précédente, ni de VWAP des séances Asie, Europe ou US de la veille.
- Au changement de contrat, la période qui l'enjambe mélange les barres des deux contrats, comme les courbes de VWAP Pro.

---

# Prior VWAP · getting started

> **Disclaimer.** This study is a work in constant progress: it is not perfect, its values depend on the bars loaded in the chart and on Turning Trade's files. It never replaces your own judgment or your visual reading of the chart. It suggests, you decide.

## In short

The final VWAP of the previous session (pdVWAP), of the previous week (pwVWAP) and of the previous month (pmVWAP), each as a horizontal line over the bars of the next period, turned on or off by its checkbox and drawn in its own colour. As with pivots, each period carries the level derived from the previous one, drawn as steps over the history: the chart reads as it looked live. The current period extends to the right edge.

## A bit of math

The VWAP of a period is the average price weighted by the volume traded at each price:

VWAP = Σ (price × volume) / Σ volume

over all the bars of the period, computed exactly as VWAP Pro does with its default source: the footprint's volume per price (bid + ask at each level) when the bar has it, else the typical price (H + L + C) / 3 times the bar's volume. Filler bars of a missing day do not count. The level drawn is the last VWAP value of the previous period: it sits on the last point of VWAP Pro's DVWAP, wVWAP or mVWAP curve for that period, with no rounding to the tick.

The session is the chart's (18:00 to 17:00 New York on an ETH chart, 09:30 to 16:00 on an RTH chart), like VWAP Pro's "Daily" anchor; the week is the ISO week (Monday to Friday), the month the calendar month, by session date.

## What it is for

A period's VWAP is the average price paid by everyone who traded during that period. Above yesterday's VWAP, yesterday's buyers are on average in profit and its sellers at a loss; below it, the reverse. The level is a balance reference: price often comes back to test it, and acceptance above or below it tells which side has taken over since the previous session. The pwVWAP and pmVWAP give the same reference at the scale of slower participants; a pdVWAP close to a pwVWAP or pmVWAP weighs more.

What it changes for the decision: a level known from the open, to place price against the previous period's value, set targets and stops, or wait for a reaction. A level is only worth the price reaction when it gets there.

## Reading the chart

- **Horizontal segments**, one per period, over the period's bars. The current period runs to the right edge.
- Each segment is in its period's colour and opacity, label included.
- **Labels on the chart** at the start of each segment: `pdVWAP`, `pwVWAP`, `pmVWAP`.
- **Axis labels** (optional): price and name of the current period of each type, in the price gutter.
- Monthly is drawn under weekly, itself under daily.

## Settings

The shared settings, then one sub-section per period opened by its checkbox, followed by a rule. Labels below are those shown when Turning Trade is set to English.

| Setting | Role | Default |
|---|---|---|
| Labels on the chart | Level names at the start of segments | checked |
| Axis labels | Price and name of the current period's levels in the price gutter | unchecked |
| Thickness | Line thickness, from 0.5 to 4 | 1.5 |
| **Prior session VWAP** | Checkbox: shows or hides the pdVWAP | checked |
| Color | Colour of the pdVWAP | yellow |
| Opacity | Opacity of the line and its label, from 0.05 to 1 | 1 |
| **Prior week VWAP** | Checkbox: shows or hides the pwVWAP | checked |
| Color | Colour of the pwVWAP | cyan |
| Opacity | Opacity of the line and its label, from 0.05 to 1 | 1 |
| **Prior month VWAP** | Checkbox: shows or hides the pmVWAP | checked |
| Color | Colour of the pmVWAP | violet |
| Opacity | Opacity of the line and its label, from 0.05 to 1 | 1 |

### Known limits

- **Nothing from an incomplete previous period.** The previous session must be the previous weekday's and be loaded from its first hour to less than 4 h before its end (a CME early close still counts, on 45-minute, 2-hour and 4-hour charts too). A week or month only gives a level to the one right after it, and only if it has a complete session for each of its weekdays. A history starting mid-session, a tick chart whose history is still loading, a missing day (whether TT fills it with a blank or not) hide the level that depends on it.
- **Previous period completed from the files.** What the chart does not hold (a tick chart keeps only its last sessions) is read from the candles' minute file, twenty-four rolling sessions, then, for older days, from the hub's per-day minute archive, which goes back to late August 2026: the session, week or month before the chart's first period, and the days missing from that first period. The levels show once the files are read, a few frames after the chart opens. A day missing from those files, or not reaching the close within a few minutes, hides the period.
- Full CME closures (New Year's Day, Good Friday, Christmas, observed days included) come from Turning Trade's calendar and do not count as missing days: the Monday after Good Friday takes Thursday's VWAP.
- **Fixed price source**: the footprint's volume per price, else (H + L + C) / 3. A VWAP Pro set to "(H+L+C)/3 × volume" or "Close × volume" will show a curve that does not end at the same price.
- No standard deviations of the previous period, no VWAP of the previous day's Asian, European or US sessions.
- At a contract roll, the period spanning it mixes the bars of both contracts, as VWAP Pro's curves do.
