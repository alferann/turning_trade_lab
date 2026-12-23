# Zones d'offre et de demande

> Outil en évolution, pas parfait. Il ne remplace jamais ton jugement ni ta lecture visuelle du graphe.

## Ce que fait l'étude

Elle repère les zones d'offre et de demande selon le modèle base + départ : une à quelques bougies d'hésitation (la base), puis une à quelques bougies impulsives qui en sortent (la jambe de départ).

- **Unité de détection** : les zones se cherchent sur des bougies plus fines que celles du graphe, construites depuis les minutes que le graphe a chargées, puis se dessinent sur les bougies du graphe. Sur un graphe 2H, base et départ tombent souvent dans la même bougie : la zone n'y est plus visible, alors qu'elle l'est en 45 min. En « Auto », l'unité vaut environ 3/8 de celle du graphe (45 min en 2H, 20 min en 1H, 1h30 en 4H, rien sous un graphe 5 min). Un graphe dont l'unité est égale ou plus fine que celle de détection cherche sur ses propres bougies.
- **Base** : bougie dont le corps fait au plus 60 % de son range, une à cinq à la suite. Le corps et le range se mesurent depuis la clôture précédente : une bougie qui ouvre en gap (ouverture du dimanche soir, par exemple) porte ce gap dans son corps, c'est donc un départ et non une base.
- **Jambe de départ** : une à trois bougies de même sens, chacune au corps au-delà de cette part, dont la clôture s'éloigne de la base d'au moins 1,5 fois le range moyen des 14 barres qui précèdent la jambe (au-dessus du plus haut de la base pour une demande, sous son plus bas pour une offre). La zone apparaît à la clôture de la bougie qui atteint ce seuil : un départ en deux temps compte, même si aucune des deux bougies ne suffit seule.
- **Demande** (départ haussier) : du plus haut corps de la base (bord proximal) à sa plus basse mèche (bord distal). **Offre** (départ baissier) : du plus bas corps de la base à sa plus haute mèche.
- Le type du motif vient de la bougie qui précède la base : RBR et DBR pour une demande, RBD et DBD pour une offre (R = hausse, D = baisse, B = base).

**Blocs d'ordres (méthode LuxAlgo)**, l'autre méthode au choix, reprise de l'indicateur « Order Blocks & Breaker Blocks » de LuxAlgo, sans les breakers : un sommet de swing est une bougie plus haute que les N suivantes (10 par défaut), un creux le miroir. À la première clôture au-dessus du dernier sommet, le bloc haussier est la bougie au plus bas creux entre ce sommet et la cassure, de son bas à son haut ; miroir pour un bloc baissier sous le dernier creux. Le bloc est invalidé dès qu'un corps de bougie passe au-delà de son bord distal. Étiquette « OB ».

Une zone part de sa première bougie de base et se prolonge jusqu'à deux clôtures de suite au-delà de son bord distal (zone cassée) : une mèche ou une seule clôture qui revient tout de suite ne la casse pas. Si une mèche atteint le bord proximal sans clôture au-delà, la zone est testée : elle reste, atténuée à partir de ce contact.

## À quoi ça sert

Une base suivie d'un départ violent marque un endroit où des ordres n'ont pas tous été servis : quand le prix y revient, ces ordres restants peuvent le repousser. Une zone fraîche (jamais revisitée) est souvent jugée plus solide qu'une zone testée, qui a déjà consommé une partie de ces ordres. Une zone n'est pas un signal d'entrée : c'est un endroit où regarder comment le prix réagit.

## Lire le graphe

- Zones vertes : demande. Zones rouges : offre.
- Partie pleine : zone fraîche. Partie atténuée : zone testée, depuis la bougie du premier contact.
- Zone qui s'arrête avant le bord droit : cassée par une clôture, ou arrêtée par un trou de données.
- Zone en marche d'escalier au trait de roulement de TT (« NQH7 », par exemple) : TT ne raccorde pas les contrats, le prix y saute de l'écart entre les deux échéances. La zone continue, décalée de l'écart que TT a mesuré ce jour-là sur les deux échéances (celui de l'infobulle du trait), et reste à son prix d'origine avant le trait. Sans écart mesuré (« Écart non mesuré » dans l'infobulle), les zones en cours s'arrêtent à la bougie d'avant le trait.
- Le type du motif (RBR, DBR, RBD, DBD) en haut à gauche de chaque zone assez haute.

## Réglages

- **Méthode** : « Base + départ » (défaut) ou « Blocs d'ordres (LuxAlgo) », pour comparer les deux sur le même graphe.
- **Unité de détection** : « Auto (rapport au graphe) » (défaut), « Plusieurs unités » (l'auto, deux crans plus fine et celle du graphe, superposées : les plus fines par-dessus, plus pâles, l'unité écrite après le type, par exemple « DBR 45m »), « Graphe », ou une unité fixe. Quelle unité choisir : voir plus bas.
- **Longueur de swing (blocs d'ordres)** : bougies de chaque côté d'un sommet ou d'un creux de swing (10). Ne sert qu'aux blocs d'ordres ; les réglages qui suivent, jusqu'aux clôtures de cassure, ne servent qu'à base + départ.
- **Période du range moyen** : nombre de barres du range moyen qui sert d'étalon au départ (14).
- **Départ minimal (× range moyen)** : distance minimale entre la clôture de la jambe et la base (1,5). Plus haut, moins de zones, plus franches.
- **Corps de base maximal (% du range)** : au plus cette part, c'est une base ; au-delà, une bougie de départ possible (60).
- **Bougies de base au plus** : une base plus longue n'est pas retenue (5).
- **Clôtures de cassure** : clôtures de suite au-delà du bord distal qui cassent la zone (2).
- **Bougies de départ au plus** : longueur maximale de la jambe de départ (3). À 1, seule une bougie de départ isolée compte.
- **Couleur demande**, **Couleur offre**.
- **Opacité des zones**, **Opacité des zones testées** : partie fraîche et partie testée.
- **Zones cassées** : montre ou cache les zones cassées ou arrêtées par un trou.
- **Type de motif** : l'étiquette RBR, DBR, RBD, DBD.
- **Étiquettes d'axe** : le bord proximal des zones encore en jeu dans la gouttière des prix (décochée).
- **Légende** : « calcul en cours » pendant le premier calcul, et l'attente des trous sur un graphe en ticks.

## Quelle unité de détection

Mesuré le 2026-12-09 sur ES et NQ (20 séances) contre neuf zones tracées à la main sur un graphe 2H : 9 sur 9 en 45 min, 6 en 1 h, 6 en 2 h, 5 en 30 min. En dessous de 45 min, les bases rétrécissent, les départs se morcellent et les zones de cette échelle se perdent ; au-dessus, base et départ se confondent dans une même bougie. Pour suivre ces zones de swing, garde 45 min sur les graphes de 1 h à 4 h. Pour des zones plus fines, prends un graphe plus court ou une unité plus petite.

« Auto » reprend ce rapport (45 min pour un graphe 2H) pour toutes les unités de graphe. Choisir l'unité sur la tenue passée des zones a été essayé : avec 20 séances, il n'y a que 3 à 13 zones testées par unité au-delà de 30 min, et le classement change d'un jour à l'autre. « Plusieurs unités » montre l'imbrication sans choisir.

Les blocs d'ordres de LuxAlgo, sur les mêmes zones : 7 sur 9 au mieux, avec trois fois plus de zones. C'est pourquoi base + départ reste la méthode par défaut.

## Limites connues

- Graphes en bougies seulement. L'unité de détection demande des minutes chargées par la page : sinon, les bougies du graphe.
- Une zone se pose sur la bougie du graphe qui contient sa première bougie de base, et s'arrête sur celle qui contient sa cassure.
- La première image après le chargement coûte quelques dizaines de millisecondes (environ 40 en « Plusieurs unités » sur NQ), une seule fois.
- Blocs d'ordres : un sommet ou un creux n'est connu que N bougies après lui, donc un bloc n'apparaît qu'à la cassure qui suit.
- Barres closes seulement : la bougie en cours ne crée, ne teste ni ne casse aucune zone avant sa clôture.
- Données manquantes (barre de comblement, plus de 10 minutes sans barre au-delà d'une barre, jour ouvré manquant, séance coupée ou entamée en retard, trous connus de TT sur un graphe en ticks, volume ou range) : toutes les zones en cours s'arrêtent à la barre d'avant, et aucune base, aucun départ ni range moyen n'est pris à travers le trou. Sur une unité de détection plus fine que le graphe, les trous se jugent à la minute. Les clôtures anticipées du CME (Thanksgiving, son lendemain, le 24 décembre) ne sont pas des trous ; un 3 juillet écourté en serait un.
- Roulement d'échéance : l'écart est celui que TT a mesuré sur les deux contrats, pas un prix ajusté ; une zone décalée est donc approchée à l'écart près du jour de la mesure. La bougie qui contient la bascule mélange les deux contrats : elle ne crée, ne teste ni ne casse aucune zone, et aucune base, aucun départ ni range moyen n'est pris à travers la bascule. Sur renko, range ou reversal, les barres que le saut de prix pose d'un coup sont ignorées de même. Le décalage vaut dès la première bougie du nouveau contrat, même en cours, et une bougie en cours qui suit un trou arrête déjà les zones. Si TT n'a pas encore lu ses roulements, l'étude dessine comme avant, puis se recalcule quand ils arrivent. Sur un graphe journalier, le roulement n'est pas vu : les zones y restent à leur prix d'origine.
- Sur un graphe en minutes court, beaucoup de zones : monter le départ minimal ou cacher les zones cassées.
- Aucune lecture du volume ni du delta : la zone vient de la forme des bougies seule.

---

# Supply & Demand Zones

> A tool in progress, not perfect. It never replaces your own judgment and visual reading of the chart.

## What it does

It finds supply and demand zones with the base + departure model: one to a few hesitation candles (the base), then one to a few impulsive candles leaving it (the departure leg).

- **Detection timeframe**: zones are searched on candles finer than the chart's, built from the minutes the chart loaded, then drawn on the chart's candles. On a 2H chart, base and departure often fall in the same candle: the zone no longer shows there, while it does on 45 minutes. On "Auto", the timeframe is about 3/8 of the chart's (45 min on 2H, 20 min on 1H, 1h30 on 4H, none below a 5-minute chart). A chart whose timeframe is equal to or finer than the detection one searches its own candles.
- **Base**: a candle whose body is at most 60% of its range, one to five in a row. Body and range are measured from the previous close: a candle opening on a gap (the Sunday evening open, for instance) carries that gap in its body, so it is a departure, not a base.
- **Departure leg**: one to three candles in the same direction, each with a body over that share, whose close moves away from the base by at least 1.5 times the average range of the 14 bars before the leg (above the base high for demand, below its low for supply). The zone appears at the close of the candle that reaches this threshold: a departure in two steps counts, even if neither candle is enough alone.
- **Demand** (bullish departure): from the highest body of the base (proximal edge) to its lowest wick (distal edge). **Supply** (bearish departure): from the lowest body of the base to its highest wick.
- The pattern type comes from the candle before the base: RBR and DBR for demand, RBD and DBD for supply (R = rally, D = drop, B = base).

**Order blocks (LuxAlgo method)**, the other method to choose, taken from LuxAlgo's "Order Blocks & Breaker Blocks" indicator without the breakers: a swing high is a candle higher than the N after it (10 by default), a swing low the mirror. On the first close above the last swing high, the bullish block is the candle with the lowest low between that high and the break, from its low to its high; mirrored for a bearish block below the last swing low. The block is invalidated as soon as a candle body goes beyond its distal edge. Label "OB".

A zone starts at its first base candle and runs until two closes in a row beyond its distal edge (broken zone): a wick, or a single close that comes straight back, does not break it. If a wick reaches the proximal edge without a close beyond, the zone is tested: it stays, dimmed from that touch on.

## What it is for

A base followed by a sharp departure marks a place where orders were not all filled: when price comes back, those remaining orders may push it away. A fresh zone (never revisited) is often seen as stronger than a tested one, which has already used up part of those orders. A zone is not an entry signal: it is a place to watch how price reacts.

## Reading the chart

- Green zones: demand. Red zones: supply.
- Solid part: fresh zone. Dimmed part: tested zone, from the candle of the first touch.
- A zone that stops before the right edge: broken by a close, or stopped by a data gap.
- A zone stepping at TT's roll line ("NQH7", for instance): TT does not join contracts, price jumps there by the spread between the two expiries. The zone carries on, shifted by the spread TT measured that day on both expiries (the one in the line's tooltip), and stays at its original price before the line. Without a measured spread ("Écart non mesuré", spread not measured, in the tooltip), running zones stop at the candle before the line.
- The pattern type (RBR, DBR, RBD, DBD) at the top left of each zone tall enough.

## Settings

- **Method**: "Base + departure" (default) or "Order blocks (LuxAlgo)", to compare both on the same chart.
- **Detection timeframe**: "Auto (ratio to chart)" (default), "Several timeframes" (the automatic one, two steps finer, and the chart's, stacked: finer ones on top and paler, the timeframe written after the type, e.g. "DBR 45m"), "Chart", or a fixed timeframe. Which one to choose: see below.
- **Swing length (order blocks)**: candles on each side of a swing high or low (10). Used by order blocks only; the settings that follow, down to closes to break, are used by base + departure only.
- **Average range period**: bars of the average range the departure is measured against (14).
- **Minimum departure (× average range)**: minimum distance between the leg's close and the base (1.5). Higher means fewer, sharper zones.
- **Maximum base body (% of range)**: up to this share it is a base; beyond, a possible departure candle (60).
- **Maximum base candles**: a longer base is not kept (5).
- **Closes to break**: closes in a row beyond the distal edge that break the zone (2).
- **Maximum departure candles**: maximum length of the departure leg (3). At 1, only a single departure candle counts.
- **Demand color**, **Supply color**.
- **Zone opacity**, **Tested zone opacity**: fresh part and tested part.
- **Broken zones**: shows or hides zones broken or stopped by a gap.
- **Pattern type**: the RBR, DBR, RBD, DBD label.
- **Axis labels**: the proximal edge of zones still in play in the price gutter (unchecked).
- **Legend**: "computing" during the first computation, and the wait for data gaps on a tick chart.

## Which detection timeframe

Measured on 2026-12-09 on ES and NQ (20 sessions) against nine zones drawn by hand on a 2H chart: 9 out of 9 on 45 minutes, 6 on 1 hour, 6 on 2 hours, 5 on 30 minutes. Below 45 minutes, bases shrink, departures break up and zones of this scale get lost; above, base and departure merge into one candle. To follow these swing zones, keep 45 minutes on 1H to 4H charts. For finer zones, take a shorter chart or a smaller timeframe.

"Auto" applies this ratio (45 minutes for a 2H chart) to every chart timeframe. Choosing the timeframe from how zones held in the past was tried: with 20 sessions there are only 3 to 13 tested zones per timeframe above 30 minutes, and the ranking changes from one day to the next. "Several timeframes" shows the nesting without choosing.

LuxAlgo's order blocks, on the same zones: 7 out of 9 at best, with three times as many zones. That is why base + departure stays the default method.

## Known limits

- Candle charts only. The detection timeframe needs minutes loaded by the page: otherwise, the chart's candles.
- A zone is placed on the chart candle holding its first base candle, and stops on the one holding its break.
- The first frame after loading costs a few tens of milliseconds (about 40 on "Several timeframes" on NQ), once.
- Order blocks: a swing high or low is only known N candles after it, so a block only appears at the break that follows.
- Closed bars only: the running candle creates, tests or breaks no zone before it closes.
- Missing data (filler bar, more than 10 minutes without a bar beyond one bar, missing business day, session cut or joined late, gaps known to TT on a tick, volume or range chart): every running zone stops at the bar before, and no base, departure or average range is taken across the gap. On a detection timeframe finer than the chart, gaps are judged to the minute. The CME's early closes (Thanksgiving, the day after, December 24) are not gaps; a shortened July 3 would be one.
- Contract roll: the spread is the one TT measured on both contracts, not an adjusted price; a shifted zone is therefore approximate, to within the spread of the measurement day. The candle holding the switch mixes both contracts: it creates, tests or breaks no zone, and no base, departure or average range is taken across the switch. On renko, range or reversal charts, the bars the price jump lays at once are ignored the same way. The shift applies from the first candle of the new contract, even while it is still forming, and a forming candle after a gap already stops the zones. If TT has not read its rolls yet, the study draws as before, then recomputes when they arrive. On a daily chart the roll is not seen: zones stay at their birth price.
- On a short minute chart, many zones: raise the minimum departure or hide broken zones.
- No volume or delta reading: a zone comes from the shape of the candles alone.
