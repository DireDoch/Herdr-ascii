# Herdr ASCII

L'habillage de Herdr et son environnement Git illustré.

## Language

**Environnement Git** :
L'espace unique qui réunit la scène et les informations Git du dépôt actif.
_Avoid_: panneau Git, dashboard ASCII

**Mode** :
Ce que montre la zone centrale de l'environnement Git : Changes (travail non commité) ou Git tree (historique).
_Avoid_: onglet, vue

**Scène** :
Illustration originale, avec son sujet et ses mouvements propres, qui sert de fond à l'environnement Git, à Usage et à Images.
_Avoid_: bannière, backdrop, animation

**Visibilité du décor** :
À quel point on voit la scène, de 0 à 100 % ; une seule valeur pour tous les panneaux.
_Avoid_: luminosité, opacité

**Visibilité des panneaux** :
À quel point on voit ce qui est posé sur la scène, de 0 à 100 % ; une seule valeur pour tous les panneaux.
_Avoid_: luminosité, premier plan

**Scène vue seule** :
La scène quand les panneaux sont discrets ou cachés : en couleurs vives partout. C'est la même image que derrière les panneaux, sans partie calmée.
_Avoid_: plein écran, recadrage

**Scène 1, scène 2** :
Les scènes d'un thème, numérotées, au choix de la personne (`c`) : pour Tokyo Night, la baie et la fenêtre.
_Avoid_: vue

**Calque** :
Ce qui reste devant tout ce qui bouge dans une scène : la personne à la fenêtre, sa fumée, le chat.

**Couleur d'action** :
La couleur réservée à ce qu'on peut presser, propre à chaque thème.
_Avoid_: accent

**Vignette** :
La scène d'un thème en petit et fixe, sur sa carte dans le sélecteur ; la même scène que dans les panneaux.
_Avoid_: aperçu, bandeau

**Sujet** :
L'élément d'une scène qui doit rester reconnaissable et visible (la tour, les grenouilles).

**Zone dégagée** :
La partie de l'environnement Git qu'aucune information ne couvre, réservée au sujet.
_Avoid_: safe area, espace vide

**Image représentative** :
L'instant choisi d'une scène, montré quand les animations sont coupées.
_Avoid_: image statique, fallback

**Scène de repli** :
La scène neutre des thèmes qui n'ont pas la leur.

**Thème d'origine** :
Le thème à partir duquel un thème Custom a été créé ; il en détermine la scène.
_Avoid_: thème parent, base

**Skin** :
Le jeu de caractères du reste de l'habillage (ASCII, TUI, DOS, CRT, Rogue) ; dans l'environnement Git, il ne change que le dessin de la scène.
_Voir_: profil
_Avoid_: thème, look

**Profil** :
La façon dont un skin dessine une scène : ses caractères pour chaque matière, et leurs couleurs. La composition ne change pas.
_Avoid_: moteur de rendu, second sélecteur

**Matière** :
Ce qu'une scène dit d'un endroit (lune, nuage, poutre, fenêtre...), sans jamais nommer un caractère.

**Signal** :
Un changement réel du dépôt transmis à la scène : nouveau commit, merge, ou présence de changements non commités.
_Avoid_: événement Git, trigger

**Panneau Images** :
Le panneau qui montre les images et les PDF d'un dossier, la liste à gauche, l'aperçu à droite.
_Avoid_: visionneuse, galerie, page viewer

**Film** :
La version animée d'un fichier, préparée hors de Herdr quand il ne sait pas la jouer lui-même ; l'image fixe reste affichée en attendant.

**Panneau de détail** :
Le cadre qui montre ce qui est sélectionné dans la liste ; il peut s'agrandir pour lire un diff.

**Relevé** :
Ce que les agents ont consommé, lu une seule fois dans leurs journaux locaux pour Usage et pour les budgets ; il dit s'il est partiel.
_Avoid_: scan, statistiques
