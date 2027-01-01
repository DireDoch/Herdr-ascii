# Les scènes sont des planches SVG déplacées par une horloge

Herdr repeint toute la fenêtre à chaque changement et recommande ses animations natives plutôt qu'un timer. Nous utilisons quand même un timer unique, à 8 battements par seconde au plus, qui déplace des planches SVG préparées d'avance dans une vue imbriquée. Mesuré sur un prototype, c'est moins cher (3 à 4,5 % d'un cœur) que 150 éléments natifs désynchronisés (10,5 %), et le dashboard n'est jamais recalculé.

Les images générées vont dans un dossier voisin sous `mods/`, toujours sous les mêmes noms : dans le dossier du mod elles le rechargeraient en boucle, et hors de `mods/` Herdr ne les rafraîchit pas.

Correction du 2026-12-31 : nous avions écarté les GIF et WebP animés parce qu'ils restaient figés. Herdr les anime en fait, mais seulement quand sa fenêtre est active, ce que n'était pas celle du banc d'essai (sans clavier). Le panneau Images s'appuie dessus. La décision reste la même pour les scènes tant que leur coût n'a pas été remesuré.

Mesures et solutions écartées : [animation-benchmark.md](../design/animation-benchmark.md).
