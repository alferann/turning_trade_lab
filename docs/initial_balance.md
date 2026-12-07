# Initial Balance · prise en main

*English version below.*

> **Avertissement.** Cette étude est un outil en évolution permanente : elle n'est pas parfaite, ses valeurs dépendent des barres chargées dans le graphe. Elle ne remplace en aucun cas votre propre jugement ni votre lecture visuelle du graphe. Elle propose, vous décidez.

## En deux mots

Le haut et le bas des N premières minutes de la séance en cours, avec la zone entre les deux, tracés depuis la première barre de la fenêtre jusqu'au bord droit. Fenêtre RTH (09:30 New York) ou ETH (18:00 New York). Pendant la fenêtre, la plage se dessine en formation ; elle devient définitive à la fin. En option, le haut et le bas de la nuit (OVH, OVL).

Elle remplace l'exemple « Plage de la première heure » livré par Turning Trade, qui ne lisait que la première séance de l'historique et comptait sa première heure depuis l'ouverture du graphe (18:00 sur un graphe ETH).

## Un peu de maths

IBH = plus haut des barres dont la minute de séance tombe dans [début, début + N), IBL = plus bas des mêmes barres. Sur 60 minutes à partir de 09:30, c'est l'Initial Balance ; sur 5, 15 ou 30 minutes, l'opening range (ORH, ORL). OVH et OVL sont le plus haut et le plus bas de 18:00 à 09:30.

## À quoi ça sert

L'Initial Balance résume le premier rapport de force de la séance régulière. Une IB étroite annonce souvent une extension dans la journée, une IB large une séance plus contenue. La sortie de l'IB, au-dessus ou en dessous, signale le camp qui prend l'initiative ; un retour dans l'IB après une sortie ratée est un signal de rejet. Le haut et le bas de la nuit servent de premiers repères à l'ouverture : un prix qui reste entre OVH et OVL reste dans l'équilibre de la nuit.

Ce que ça change pour la décision : des niveaux connus tôt dans la séance pour placer entrées de cassure, objectifs et stops.

## Lire le graphe

- **Haut et bas** en traits horizontaux, de la première barre de la fenêtre au bord droit ; **zone** entre les deux.
- **En formation** pendant la fenêtre : tirets atténués, légende en bas à gauche (« IBH/IBL en formation, jusqu'à 10:30 ET »).
- **Étiquettes à gauche**, au début des traits et au-dessus : `IBH 7362.00`, `IBL 7323.50` (ou `ORH`, `ORL`), `OVH`, `OVL`.
- **Séance en cours seulement** : rien sur les séances précédentes. Avant le début de la fenêtre, la légende dit à quelle heure elle commence.

## Configurer

| Réglage | Rôle | Défaut |
|---|---|---|
| Séance de référence | RTH : fenêtre à partir de 09:30 New York ; ETH : à partir de 18:00 (graphe ETH seulement) | RTH |
| Durée (minutes) | Longueur de la fenêtre, de 1 à 390 | 60 |
| Noms des niveaux | IBH / IBL ou ORH / ORL | IBH / IBL |
| **Haut de la plage** | Case à cocher, puis couleur, style (plein, tirets, pointillés), épaisseur, opacité | cyan, plein, 1,5, 0,9 |
| **Bas de la plage** | Mêmes réglages pour le bas | cyan, plein, 1,5, 0,9 |
| **Zone de la plage** | Case à cocher, couleur, opacité | cyan, 0,08 |
| **Haut et bas de la nuit (OVH, OVL)** | Case à cocher, couleur, style, épaisseur, opacité ; graphe ETH seulement | décochée, violet, tirets |
| Étiquettes à gauche | Noms des niveaux au début des traits | cochée |
| Prix dans les étiquettes | Ajoute le prix au nom | cochée |
| Étiquettes d'axe | Badges dans la gouttière des prix, à droite, dans la couleur du niveau : IBH, IBL, OVH et OVL | décochée |
| Légende | Phrases en bas à gauche : en formation, pas encore ouverte, masqué | cochée |

### Limites connues

- **Fenêtre incomplète, plage masquée.** La plage n'est tracée que si le graphe tient la fenêtre en entier : première barre au plus 10 minutes après le début (une heure sur ticks, volume ou range), pas de barre de comblement, pas d'écart entre deux barres au-delà de leur durée plus 10 minutes, et, une fois la fenêtre close, une dernière barre qui en couvre la fin. Sur ticks, volume et range, ce sont les trous connus de Turning Trade qui décident. La raison s'affiche dans la légende. Même règle pour OVH et OVL.
- **Unité plus large que la fenêtre.** Une barre à cheval sur le début ou la fin de la fenêtre mêlerait d'autres prix : sur un graphe en 1 heure, la fenêtre de 09:30 est masquée. Choisir une unité qui divise la fenêtre (1, 5, 15 ou 30 minutes pour 09:30-10:30).
- **Ticks, volume et range.** Une barre qui commence avant 09:30 et finit après n'entre pas dans la fenêtre : ses prix d'après 09:30 manquent à la plage. Pour une IB exacte, un graphe en minutes.
- Les heures sont celles du CME (ES, NQ) : 18:00 et 09:30 New York, changement d'heure compris.

---

# Initial Balance · getting started

> **Disclaimer.** This study is a work in constant progress: it is not perfect, its values depend on the bars loaded in the chart. It never replaces your own judgment or your visual reading of the chart. It suggests, you decide.

## In short

The high and low of the first N minutes of the current session, with the zone between them, drawn from the window's first bar to the right edge. RTH window (09:30 New York) or ETH (18:00 New York). During the window the range is drawn as developing; it becomes final at its end. As an option, the overnight high and low (OVH, OVL).

It replaces the "First hour range" example shipped with Turning Trade, which only read the first session of the history and counted its first hour from the chart's open (18:00 on an ETH chart).

## A bit of math

IBH = highest high of the bars whose session minute falls in [start, start + N), IBL = lowest low of the same bars. Over 60 minutes from 09:30 this is the Initial Balance; over 5, 15 or 30 minutes, the opening range (ORH, ORL). OVH and OVL are the highest and lowest prices from 18:00 to 09:30.

## What it is for

The Initial Balance sums up the first balance of power of the regular session. A narrow IB often leads to a range extension later in the day, a wide one to a more contained session. Leaving the IB, above or below, shows which side takes the initiative; a return into the IB after a failed breakout is a rejection signal. The overnight high and low are the first references at the open: price holding between OVH and OVL stays in the overnight balance.

What it changes for the decision: levels known early in the session to place breakout entries, targets and stops.

## Reading the chart

- **High and low** as horizontal lines, from the window's first bar to the right edge; **zone** between them.
- **Developing** during the window: dimmed dashes, legend at the bottom left ("IBH/IBL developing, until 10:30 ET").
- **Labels on the left**, at the start of the lines and above them: `IBH 7362.00`, `IBL 7323.50` (or `ORH`, `ORL`), `OVH`, `OVL`.
- **Current session only**: nothing on previous sessions. Before the window starts, the legend tells when it does.

## Settings

Labels below are those shown when Turning Trade is set to English.

| Setting | Role | Default |
|---|---|---|
| Reference session | RTH: window from 09:30 New York; ETH: from 18:00 (ETH chart only) | RTH |
| Duration (minutes) | Window length, from 1 to 390 | 60 |
| Level names | IBH / IBL or ORH / ORL | IBH / IBL |
| **Range high** | Checkbox, then color, style (solid, dashes, dots), width, opacity | cyan, solid, 1.5, 0.9 |
| **Range low** | Same settings for the low | cyan, solid, 1.5, 0.9 |
| **Range zone** | Checkbox, color, opacity | cyan, 0.08 |
| **Overnight high and low (OVH, OVL)** | Checkbox, color, style, width, opacity; ETH chart only | unchecked, purple, dashes |
| Labels on the left | Level names at the start of the lines | checked |
| Prices in labels | Adds the price to the name | checked |
| Axis labels | Tags in the price gutter, on the right, in the level's color: IBH, IBL, OVH and OVL | unchecked |
| Legend | Lines at the bottom left: developing, not open yet, hidden | checked |

### Known limits

- **Incomplete window, range hidden.** The range is drawn only if the chart holds the whole window: first bar at most 10 minutes after the start (one hour on ticks, volume or range), no filler bar, no gap between two bars beyond their duration plus 10 minutes, and, once the window is closed, a last bar covering its end. On ticks, volume and range, Turning Trade's known gaps decide. The reason shows in the legend. Same rule for OVH and OVL.
- **Bar size wider than the window.** A bar straddling the window's start or end would mix in other prices: on a 1-hour chart, the 09:30 window is hidden. Pick a bar size that divides the window (1, 5, 15 or 30 minutes for 09:30-10:30).
- **Ticks, volume and range.** A bar starting before 09:30 and ending after it is not in the window: its post-09:30 prices are missing from the range. For an exact IB, use a minute chart.
- Times are the CME's (ES, NQ): 18:00 and 09:30 New York, daylight saving included.
