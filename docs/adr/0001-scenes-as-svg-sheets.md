# Les scènes sont des planches SVG déplacées par une horloge

Herdr repeint toute la fenêtre à chaque changement et recommande ses animations natives plutôt qu'un timer. Nous utilisons quand même un timer unique, à 8 battements par seconde au plus, qui déplace des planches SVG préparées d'avance dans une vue imbriquée. Mesuré sur un prototype, c'est moins cher (3 à 4,5 % d'un cœur) que 150 éléments natifs désynchronisés (10,5 %), et le dashboard n'est jamais recalculé. Les GIF et WebP animés restent figés dans un mod.

Les images générées vont dans un dossier voisin sous `mods/`, toujours sous les mêmes noms : dans le dossier du mod elles le rechargeraient en boucle, et hors de `mods/` Herdr ne les rafraîchit pas.

Mesures et solutions écartées : [animation-benchmark.md](../design/animation-benchmark.md).
