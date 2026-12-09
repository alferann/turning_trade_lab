# Ouverture et clôture du jour · prise en main

*English version below.*

> **Avertissement.** Cette étude est un outil en évolution permanente : elle n'est pas parfaite, ses niveaux dépendent des barres chargées dans le graphe, et elle masque un niveau que le graphe ne tient pas à ses bornes plutôt que de le tracer faux. Elle ne remplace en aucun cas votre propre jugement ni votre lecture visuelle du graphe. Elle propose, vous décidez.

## En deux mots

Deux traits horizontaux prolongés jusqu'au bord droit : le prix d'ouverture de la séance du jour, et le prix de clôture de la séance précédente. Une fois la séance du jour terminée, le second trait passe à sa propre clôture. La séance de référence est la séance complète (ETH, 18:00 New York) ou la séance régulière (RTH, 09:30 à 16:00).

## Un peu de maths

L'ouverture est l'ouverture de la première barre de la séance ; la clôture est la clôture de sa dernière barre. Les jours écourtés du CME ferment plus tôt, et c'est leur dernière barre qui fait la clôture : 13:00 New York à Thanksgiving et au Labor Day, 13:15 le lendemain de Thanksgiving et le 24 décembre (un 3 juillet écourté n'est pas connu de l'étude, sa clôture serait masquée). Le samedi et le dimanche ne comptent pas : la veille du lundi est le vendredi.

## À quoi ça sert

L'ouverture du jour partage la séance en deux camps : au-dessus, les acheteurs ont gagné la journée jusqu'ici, au-dessous les vendeurs. La clôture de la veille est la référence du gap : l'écart entre les deux traits dit de combien le marché a ouvert au-dessus ou au-dessous, et un retour sur la clôture de la veille, le comblement du gap, est une cible classique. Les deux prix servent souvent de support ou de résistance dans la journée.

## Lire le graphe

- **Ouverture** : trait plein, de la première barre du jour au bord droit.
- **Clôture veille** : trait en tirets, à partir du même endroit. Après la fin de la séance du jour, il devient **Clôture du jour** et part de sa dernière barre.
- Étiquette à gauche au-dessus de chaque trait, avec le prix si l'option est cochée.
- Raison en bas à gauche quand un trait est masqué.

## Réglages

- **Séance de référence** : ETH (18:00 New York) ou RTH (09:30 à 16:00). Sur un graphe RTH, c'est toujours la RTH.
- **Ouverture du jour**, **Clôture** : chaque trait se coche ou se décoche, avec sa couleur, son style, son épaisseur et son opacité.
- **Étiquettes à gauche**, **Prix dans les étiquettes** : le nom du niveau, et son prix.
- **Étiquettes d'axe** : le nom du niveau dans la gouttière des prix (décochée par défaut).
- **Légende** : la raison d'un masquage, en bas à gauche.

## Limites connues

- L'ouverture est masquée si la première barre arrive plus de 10 minutes après le début de la séance (une heure sur un graphe en ticks, en volume ou en range), ou si c'est une barre de comblement.
- La clôture est masquée si la séance qui la porte s'arrête plus de 10 minutes avant sa fin, si un jour ouvré manque entre elle et le jour, ou si elle n'est pas sur le graphe. Sur les graphes en ticks, en volume ou en range, un trou connu de Turning Trade autour de l'ouverture ou de la clôture masque aussi.
- En direct, pendant la pause de 17:00 à 18:00, le trait reste sur la clôture de la veille jusqu'à l'ouverture de la séance suivante.

---

# Daily Open/Close · getting started

> **Disclaimer.** This study is a work in constant progress: it is not perfect, its levels depend on the bars the chart has loaded, and it hides a level the chart does not hold at its bounds rather than draw it wrong. It never replaces your own judgment or your visual reading of the chart. It suggests, you decide.

## In short

Two horizontal lines extended to the right edge: the open of the day's session, and the close of the previous session. Once the day's session is over, the second line moves to its own close. The reference session is the full one (ETH, 18:00 New York) or the regular one (RTH, 09:30 to 16:00).

## A bit of math

The open is the open of the session's first bar; the close is the close of its last bar. Reduced CME sessions close early, and their last bar makes the close: 13:00 New York on Thanksgiving and Labor Day, 13:15 the day after Thanksgiving and on December 24 (a shortened July 3 is unknown to the study, its close would be hidden). Saturday and Sunday do not count: Monday's previous session is Friday's.

## What it is for

The day's open splits the session in two camps: above it buyers have won the day so far, below it sellers. The previous close is the gap reference: the distance between the two lines tells how far above or below the market opened, and a return to the previous close, the gap fill, is a classic target. Both prices often act as support or resistance during the day.

## Reading the chart

- **Open**: solid line, from the day's first bar to the right edge.
- **Previous close**: dashed line from the same place. After the day's session ends it becomes **Day close** and starts at its last bar.
- A label on the left above each line, with the price if the option is on.
- The reason, bottom left, when a line is hidden.

## Settings

- **Reference session**: ETH (18:00 New York) or RTH (09:30 to 16:00). On an RTH chart it is always RTH.
- **Day open**, **Close**: each line on or off, with its colour, style, width and opacity.
- **Labels on the left**, **Prices in labels**: the level's name, and its price.
- **Axis labels**: the level's name in the price gutter (off by default).
- **Legend**: the reason for hiding, bottom left.

## Known limits

- The open is hidden if the first bar comes more than 10 minutes after the session start (an hour on tick, volume or range charts), or if it is a filler bar.
- The close is hidden if its session stops more than 10 minutes before its end, if a business day is missing between it and the day, or if it is not on the chart. On tick, volume or range charts, a hole Turning Trade knows around the open or the close hides too.
- Live, during the 17:00 to 18:00 break, the line stays on the previous close until the next session opens.
