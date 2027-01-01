# Une scène, cinq profils

L'environnement Git ignorait le skin : ses scènes étaient les mêmes illustrations partout. Une scène en caractères décrit maintenant des matières (lune, nuage, poutre, fenêtre...), et le profil du skin choisi dans Herdr décide des caractères et des couleurs. Il n'y a qu'une composition à maintenir, pas cinq dessins, et pas de second sélecteur.

Les caractères sont dessinés en contours vectoriels dans les SVG, pas en texte : le rendu ne dépend pas des polices installées, et une image reste une image pour Herdr. Les contours viennent de JetBrains Mono (SIL Open Font License 1.1), dont seuls les caractères utiles sont extraits.

Chaque skin ajoute des images que Herdr garde en mémoire. Six jeux fixes sur le disque : mesuré sur un panneau de 928 x 593, la mémoire se stabilise à +72 Mo une fois les cinq skins vus. Avec deux jeux réécrits à tour de rôle, elle montait encore après 23 changements (+166 Mo).

Écarté : un dessin par skin (cinq fois le travail, compositions qui divergent) ; du texte dans la vue de Herdr (environ 20 000 éléments).
