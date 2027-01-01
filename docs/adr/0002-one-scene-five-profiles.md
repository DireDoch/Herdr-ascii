# Une scène, cinq profils

L'environnement Git ignorait le skin : ses scènes étaient les mêmes illustrations partout. Une scène en caractères décrit maintenant des matières (lune, nuage, poutre, fenêtre...), et le profil du skin choisi dans Herdr décide des caractères et des couleurs. Il n'y a qu'une composition à maintenir, pas cinq dessins, et pas de second sélecteur.

Les caractères sont dessinés en contours vectoriels dans les SVG, pas en texte : le rendu ne dépend pas des polices installées, et une image reste une image pour Herdr. Les contours viennent de JetBrains Mono (SIL Open Font License 1.1), dont seuls les caractères utiles sont extraits.

Chaque skin ajoute des images que Herdr garde en mémoire. Chaque image a donc son dossier, jamais réécrit, et n'est lue qu'une fois : mesuré sur un panneau de 928 x 593, Herdr passe de 111 Mo avec un skin à environ 200 Mo avec les cinq, puis se stabilise. Avec deux jeux réécrits à tour de rôle, la mémoire montait sans s'arrêter.

Écarté : un dessin par skin (cinq fois le travail, compositions qui divergent) ; du texte dans la vue de Herdr (environ 20 000 éléments).
