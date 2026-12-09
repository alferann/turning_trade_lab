# Zones d'offre et de demande

> Outil en évolution, pas parfait. Il ne remplace jamais ton jugement ni ta lecture visuelle du graphe.

## Ce que fait l'étude

Elle repère les zones d'offre et de demande selon le modèle base + départ : une à quelques bougies d'hésitation (la base), puis une à quelques bougies impulsives qui en sortent (la jambe de départ).

- **Base** : bougie dont le corps fait au plus 60 % de son range (`|clôture − ouverture| ≤ 60 % × (haut − bas)`), une à trois à la suite.
- **Jambe de départ** : une à trois bougies de même sens, chacune au corps au-delà de cette part, dont la clôture s'éloigne de la base d'au moins 1,5 fois le range moyen des 14 barres qui précèdent la jambe (au-dessus du plus haut de la base pour une demande, sous son plus bas pour une offre). La zone apparaît à la clôture de la bougie qui atteint ce seuil : un départ en deux temps compte, même si aucune des deux bougies ne suffit seule.
- **Demande** (départ haussier) : du plus haut corps de la base (bord proximal) à sa plus basse mèche (bord distal). **Offre** (départ baissier) : du plus bas corps de la base à sa plus haute mèche.
- Le type du motif vient de la bougie qui précède la base : RBR et DBR pour une demande, RBD et DBD pour une offre (R = hausse, D = baisse, B = base).

Une zone part de sa première bougie de base et se prolonge jusqu'à la première clôture au-delà de son bord distal (zone cassée). Si une mèche atteint le bord proximal sans clôture au-delà, la zone est testée : elle reste, atténuée à partir de ce contact.

## À quoi ça sert

Une base suivie d'un départ violent marque un endroit où des ordres n'ont pas tous été servis : quand le prix y revient, ces ordres restants peuvent le repousser. Une zone fraîche (jamais revisitée) est souvent jugée plus solide qu'une zone testée, qui a déjà consommé une partie de ces ordres. Une zone n'est pas un signal d'entrée : c'est un endroit où regarder comment le prix réagit.

## Lire le graphe

- Zones vertes : demande. Zones rouges : offre.
- Partie pleine : zone fraîche. Partie atténuée : zone testée, depuis la bougie du premier contact.
- Zone qui s'arrête avant le bord droit : cassée par une clôture, ou arrêtée par un trou de données.
- Le type du motif (RBR, DBR, RBD, DBD) en haut à gauche de chaque zone assez haute.

## Réglages

- **Période du range moyen** : nombre de barres du range moyen qui sert d'étalon au départ (14).
- **Départ minimal (× range moyen)** : distance minimale entre la clôture de la jambe et la base (1,5). Plus haut, moins de zones, plus franches.
- **Corps de base maximal (% du range)** : au plus cette part, c'est une base ; au-delà, une bougie de départ possible (60).
- **Bougies de base au plus** : une base plus longue n'est pas retenue (3).
- **Bougies de départ au plus** : longueur maximale de la jambe de départ (3). À 1, seule une bougie de départ isolée compte.
- **Couleur demande**, **Couleur offre**.
- **Opacité des zones**, **Opacité des zones testées** : partie fraîche et partie testée.
- **Zones cassées** : montre ou cache les zones cassées ou arrêtées par un trou.
- **Type de motif** : l'étiquette RBR, DBR, RBD, DBD.
- **Étiquettes d'axe** : le bord proximal des zones encore en jeu dans la gouttière des prix (décochée).
- **Légende** : « calcul en cours » pendant le premier calcul, et l'attente des trous sur un graphe en ticks.

## Limites connues

- Graphes en bougies seulement.
- Barres closes seulement : la bougie en cours ne crée, ne teste ni ne casse aucune zone avant sa clôture.
- Données manquantes (barre de comblement, plus de 10 minutes sans barre au-delà d'une barre, jour ouvré manquant, séance coupée ou entamée en retard, trous connus de TT sur un graphe en ticks, volume ou range) : toutes les zones en cours s'arrêtent à la barre d'avant, et aucune base, aucun départ ni range moyen n'est pris à travers le trou. Les clôtures anticipées du CME (Thanksgiving, son lendemain, le 24 décembre) ne sont pas des trous ; un 3 juillet écourté en serait un.
- Sur un graphe en minutes court, beaucoup de zones : monter le départ minimal ou cacher les zones cassées.
- Aucune lecture du volume ni du delta : la zone vient de la forme des bougies seule.

---

# Supply & Demand Zones

> A tool in progress, not perfect. It never replaces your own judgment and visual reading of the chart.

## What it does

It finds supply and demand zones with the base + departure model: one to a few hesitation candles (the base), then one to a few impulsive candles leaving it (the departure leg).

- **Base**: a candle whose body is at most 60% of its range (`|close − open| ≤ 60% × (high − low)`), one to three in a row.
- **Departure leg**: one to three candles in the same direction, each with a body over that share, whose close moves away from the base by at least 1.5 times the average range of the 14 bars before the leg (above the base high for demand, below its low for supply). The zone appears at the close of the candle that reaches this threshold: a departure in two steps counts, even if neither candle is enough alone.
- **Demand** (bullish departure): from the highest body of the base (proximal edge) to its lowest wick (distal edge). **Supply** (bearish departure): from the lowest body of the base to its highest wick.
- The pattern type comes from the candle before the base: RBR and DBR for demand, RBD and DBD for supply (R = rally, D = drop, B = base).

A zone starts at its first base candle and runs until the first close beyond its distal edge (broken zone). If a wick reaches the proximal edge without a close beyond, the zone is tested: it stays, dimmed from that touch on.

## What it is for

A base followed by a sharp departure marks a place where orders were not all filled: when price comes back, those remaining orders may push it away. A fresh zone (never revisited) is often seen as stronger than a tested one, which has already used up part of those orders. A zone is not an entry signal: it is a place to watch how price reacts.

## Reading the chart

- Green zones: demand. Red zones: supply.
- Solid part: fresh zone. Dimmed part: tested zone, from the candle of the first touch.
- A zone that stops before the right edge: broken by a close, or stopped by a data gap.
- The pattern type (RBR, DBR, RBD, DBD) at the top left of each zone tall enough.

## Settings

- **Average range period**: bars of the average range the departure is measured against (14).
- **Minimum departure (× average range)**: minimum distance between the leg's close and the base (1.5). Higher means fewer, sharper zones.
- **Maximum base body (% of range)**: up to this share it is a base; beyond, a possible departure candle (60).
- **Maximum base candles**: a longer base is not kept (3).
- **Maximum departure candles**: maximum length of the departure leg (3). At 1, only a single departure candle counts.
- **Demand color**, **Supply color**.
- **Zone opacity**, **Tested zone opacity**: fresh part and tested part.
- **Broken zones**: shows or hides zones broken or stopped by a gap.
- **Pattern type**: the RBR, DBR, RBD, DBD label.
- **Axis labels**: the proximal edge of zones still in play in the price gutter (unchecked).
- **Legend**: "computing" during the first computation, and the wait for data gaps on a tick chart.

## Known limits

- Candle charts only.
- Closed bars only: the running candle creates, tests or breaks no zone before it closes.
- Missing data (filler bar, more than 10 minutes without a bar beyond one bar, missing business day, session cut or joined late, gaps known to TT on a tick, volume or range chart): every running zone stops at the bar before, and no base, departure or average range is taken across the gap. The CME's early closes (Thanksgiving, the day after, December 24) are not gaps; a shortened July 3 would be one.
- On a short minute chart, many zones: raise the minimum departure or hide broken zones.
- No volume or delta reading: a zone comes from the shape of the candles alone.
