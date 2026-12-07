# Flux de moyennes mobiles

> Outil en évolution, pas parfait. Il ne remplace jamais ton jugement ni ta lecture visuelle du graphe.

## Ce que fait l'étude

Deux moyennes mobiles des clôtures, une rapide (20 barres par défaut) et une lente (50). Tant que la rapide est au-dessus de la lente, le flux est haussier : les deux MM et la zone entre elles sont en vert. Sinon il est baissier, en rouge. La couleur change au point exact où les deux MM se croisent.

- **Simple** : moyenne des N dernières clôtures.
- **Exponentielle** : `MM = MM précédente + 2 / (N + 1) × (clôture − MM précédente)`, amorcée par la moyenne simple des N premières barres. Elle réagit plus vite.
- **Pondérée** : la clôture la plus récente pèse N, la plus ancienne 1.

## À quoi ça sert

Lire d'un coup d'œil le sens du flux de fond, pour ne chercher que des entrées dans ce sens, ou pour repérer une bascule. La largeur de la zone montre l'écart entre les deux MM : une zone qui s'élargit, c'est un flux qui accélère ; une zone qui se resserre annonce souvent un croisement. Une MM réagit toujours en retard sur le prix : elle confirme un flux, elle ne l'annonce pas.

## Lire le graphe

- Zone et MM vertes : flux haussier. Rouges : flux baissier.
- Rien de tracé : la fenêtre de la MM lente contient des données manquantes (voir Limites).

## Réglages

- **Type de moyenne** : Simple (par défaut), Exponentielle ou Pondérée, pour les deux MM.
- **Période rapide**, **Période lente** : 20 et 50 barres par défaut.
- **Couleur haussière**, **Couleur baissière** : couleurs des MM et de la zone.
- **Épaisseur des MM**, **Opacité des MM** : le trait des deux MM.
- **Zone entre les MM** et **Opacité de la zone** : le remplissage entre elles.

## Limites connues

- Graphes en bougies seulement.
- Pas de MM sur données manquantes. Une barre de comblement, un écart dans la séance, une séance coupée avant sa fin ou entamée en retard, un jour ouvré absent ou un trou connu de TT (graphes en ticks, volume, range) coupent les deux MM. Elles repartent de zéro après le trou et ne reparaissent qu'une fois leur fenêtre pleine (50 barres après le trou pour la lente).
- Sur un graphe en ticks, la fin d'une séance n'est jugée qu'à 60 minutes près.
- Rapide égale à la lente : le flux compte comme baissier.

---

# Moving Average Flow

> A tool in progress, not perfect. It never replaces your own judgment and visual reading of the chart.

## What it does

Two moving averages of the closes, a fast one (20 bars by default) and a slow one (50). While the fast one is above the slow one, the flow is bullish: both averages and the zone between them are green. Otherwise it is bearish, in red. The color changes at the exact point where the two averages cross.

- **Simple**: mean of the last N closes.
- **Exponential**: `MA = previous MA + 2 / (N + 1) × (close − previous MA)`, seeded with the simple mean of the first N bars. It reacts faster.
- **Weighted**: the latest close weighs N, the oldest 1.

## What it is for

Read the underlying flow at a glance, to look only for entries in its direction, or to spot a turn. The width of the zone shows the gap between the averages: a widening zone is a flow that speeds up, a narrowing one often comes before a cross. A moving average always lags the price: it confirms a flow, it does not call it.

## Reading the chart

- Green zone and averages: bullish flow. Red: bearish flow.
- Nothing drawn: the slow average's window holds missing data (see Known limits).

## Settings

- **Average type**: Simple (default), Exponential or Weighted, for both averages.
- **Fast period**, **Slow period**: 20 and 50 bars by default.
- **Bullish color**, **Bearish color**: colors of the averages and the zone.
- **Average width**, **Average opacity**: the line of both averages.
- **Zone between averages** and **Zone opacity**: the fill between them.

## Known limits

- Candle charts only.
- No average on missing data. A filler bar, a gap inside a session, a session cut before its end or joined late, a missing business day or a hole TT knows of (tick, volume and range charts) cut both averages. They restart from scratch after the gap and only come back once their window is full (50 bars after the gap for the slow one).
- On a tick chart, the end of a session is only checked within 60 minutes.
- Fast equal to slow: the flow counts as bearish.
