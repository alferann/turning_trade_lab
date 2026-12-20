# Boîtes de sessions · prise en main

*English version below.*

> **Avertissement.** Cette étude est un outil en évolution permanente : elle n'est pas parfaite, ses boîtes dépendent des barres chargées dans le graphe, et elle n'en dessine aucune pour une session que le graphe n'a pas en entier. Elle ne remplace en aucun cas votre propre jugement ni votre lecture visuelle du graphe. Elle propose, vous décidez.

## En deux mots

Chaque session de Tokyo, Londres, New York (et de la clôture, en option) dans une boîte de sa couleur, de son plus haut à son plus bas, de sa première à sa dernière barre, comme l'indicateur Sessions de TradingView. Les sessions sont celles du panneau Sessions du monde de Turning Trade, avec leurs heures, leurs noms et leurs couleurs : on les règle à un seul endroit.

## Un peu de maths

Une session court de son heure d'ouverture jusqu'à l'ouverture de la session suivante : par défaut, Tokyo de 18:00 New York à 08:00 Londres, Londres jusqu'à 09:30 New York, New York jusqu'à 16:00 et la clôture jusqu'à 18:00. Les heures de Londres sont converties à la date de chaque séance, changements d'heure compris.

Une barre appartient à la session qui contient son milieu, comme sur les bandes de Turning Trade. La boîte va du plus haut au plus bas de ses barres. L'ouverture est celle de sa première barre, la clôture celle de sa dernière. Le VWAP est la somme des prix pondérés par le volume de chaque niveau du footprint, divisée par le volume de la session ; sans niveaux, chaque barre compte pour (H+B+C)/3 avec son volume.

## À quoi ça sert

On voit d'un coup d'œil où chaque place a fait son range : une Asie étroite qui prépare une expansion à Londres, un New York qui sort ou non du range de Londres, des extrêmes de session qui servent de repères. L'amplitude en ticks compare les sessions entre elles ; le VWAP de session dit où s'est fait l'essentiel du volume, et l'écart entre ouverture et clôture qui a gagné la session.

## Lire le graphe

- **La boîte** : hauteur = amplitude de la session, largeur = sa durée. La session en cours grandit en direct.
- **Nom** (option) : au-dessus de la boîte, à gauche.
- **Amplitude** (option) : sous la boîte, en ticks.
- **Ouverture et clôture** (option) : tirets à l'ouverture, pointillés à la clôture, sur la largeur de la boîte.
- **VWAP** (option) : trait plein sur la largeur de la boîte.

## Réglages

- **Session de Tokyo, de Londres, de New York, de clôture** : la boîte de chaque session ; la clôture (16:00 à 18:00) est décochée par défaut.
- **Opacité des boîtes** : de 0 (pas de fond) à 1.
- **Noms des sessions** : le nom du panneau Sessions du monde.
- **Traits d'ouverture et de clôture** : prix d'ouverture et de clôture de la session.
- **Amplitude en ticks** : (haut − bas) en ticks de l'instrument.
- **VWAP de la session** : prix moyen pondéré par le volume.

Heures, noms et couleurs se changent dans le panneau Sessions du monde de Turning Trade ; l'étude suit tout de suite.

## Limites connues

- Une session prise en cours (début du graphe), trouée de plus de 10 minutes, coupée avant sa fin ou qui contient une barre de comblement n'a pas de boîte. Les clôtures anticipées du CME (13:00 New York à Thanksgiving, 13:15 le lendemain et le 24 décembre) ne coupent pas la séance ; un 3 juillet écourté passerait pour une séance coupée. Sur les graphes en ticks, en volume ou en range, l'étude lit les trous connus de Turning Trade ; un trou qu'il ignore lui échappe aussi.
- La dernière session du graphe est traitée comme en cours : si l'historique s'arrête au milieu d'une session sans être en direct, sa boîte s'arrête là.
- Une session décochée dans « Compter cette session » de Turning Trade garde sa boîte : seules les cases de l'étude choisissent ce qui s'affiche.

---

# Session Boxes · getting started

> **Disclaimer.** This study is a work in constant progress: it is not perfect, its boxes depend on the bars the chart has loaded, and it draws none for a session the chart does not hold in full. It never replaces your own judgment or your visual reading of the chart. It suggests, you decide.

## In short

Each Tokyo, London, New York (and, optionally, close) session in a box of its colour, from its high to its low and from its first to its last bar, like TradingView's Sessions indicator. Sessions come from Turning Trade's world sessions panel, with their times, names and colours: you set them in one place.

## A bit of math

A session runs from its opening time to the opening of the next one: by default Tokyo from 18:00 New York to 08:00 London, London to 09:30 New York, New York to 16:00 and the close to 18:00. London times are converted at each session's date, clock changes included.

A bar belongs to the session holding its middle, as on Turning Trade's bands. The box spans the highest high and the lowest low of its bars. The open is its first bar's, the close its last bar's. The VWAP is the sum of prices weighted by the volume of each footprint level, over the session's volume; without levels, each bar counts as (H+L+C)/3 with its volume.

## What it is for

At a glance you see where each venue made its range: a narrow Asia setting up a London expansion, New York breaking London's range or not, session extremes as reference levels. The range in ticks compares sessions; the session VWAP tells where most of the volume traded, and open versus close who won the session.

## Reading the chart

- **The box**: height = the session's range, width = its duration. The live session grows in real time.
- **Name** (option): above the box, on the left.
- **Range** (option): below the box, in ticks.
- **Open and close** (option): dashes at the open, dots at the close, across the box.
- **VWAP** (option): solid line across the box.

## Settings

- **Tokyo, London, New York, close session**: each session's box; the close (16:00 to 18:00) is off by default.
- **Box opacity**: from 0 (no fill) to 1.
- **Session names**: the name from the world sessions panel.
- **Open and close lines**: the session's open and close prices.
- **Range in ticks**: (high − low) in the instrument's ticks.
- **Session VWAP**: volume-weighted average price.

Times, names and colours are changed in Turning Trade's world sessions panel; the study follows at once.

## Known limits

- A session joined late (start of the chart), with a hole over 10 minutes, cut before its end or holding a filler bar gets no box. The CME's early closes (13:00 New York on Thanksgiving, 13:15 the day after and on December 24) do not cut the session; a shortened July 3 would pass for a cut session. On tick, volume or range charts the study reads the holes Turning Trade knows; a hole Turning Trade misses is missed too.
- The chart's last session is treated as live: if the history stops mid-session without being live, its box stops there.
- A session unchecked in Turning Trade's "Count this session" keeps its box: only the study's own boxes choose what shows.
