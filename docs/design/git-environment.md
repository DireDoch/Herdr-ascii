# Environnement Git : document de conception

Document vivant : constats, décisions, idées rejetées, questions ouvertes.
Mis à jour à chaque tour de questions. Aucun code avant accord sur les décisions structurantes.

Statut : **conception approuvée le 2026-12-30 ; développement par PR (section 6)**. PR 1 à 4 fusionnées ; PR 5 (moteur, scène de repli) et 6 (Tokyo Night) livrées ensemble.

## 1. Constats (phase 1)

### Plateforme
- Herdr n'est pas un TUI : c'est une app de bureau GPUI (rendu GPU). Un mod JS décrit des éléments (`div`, texte, `image`, `svg`, `paint_path`). On n'est donc pas limité à une grille de terminal.
- **Tout redessin d'un mod redessine toute la fenêtre** (`~/.config/herdr-app/AGENTS.md`, « Animate natively, never with a timer »).
- Animations natives, sans exécuter `render` et seulement tant que c'est affiché :
  - `.frames(textes, ms)` : change le texte d'un élément, pas sa couleur ; 16 ms minimum ; horloge commune.
  - `.loop(opacity|width|height|left|top)` : aller-retour, environ 30 i/s.
  - `.transition` / `.spring` : vers une nouvelle valeur.
- `image()` accepte PNG, SVG, JPEG « et autres formats GPUI ». GIF et WebP animés y restent figés (mesuré).
- Les timers d'un mod continuent quand il est caché : tester `window()?.visible`.
- `gpui-fps` fournit un moniteur de performances utilisable pour les mesures.

### État actuel
- `gitpanel.js` (605 lignes) mêle données, navigation et rendu. `gitdata.js`, `gitmap.js` et `gitkeys.js` sont purs et testés : réutilisables.
- `scenes.js` : bandeau de 7 lignes, motifs répétés, scène choisie par mots-clés dans le nom du thème ; repli sur « dungeon ». Plusieurs thèmes partagent donc une scène.
- Changes : liste des fichiers, sans diff. Le bouton `[diff & commit]` ouvre le mod Herdr `changes`, dont le commit lance `git add -A`.
- Git tree : sur la capture du 30/12 à 18:53, la liste des commits n'apparaît pas (16 commits annoncés, zone vide). Cause confirmée le 31/12 : `on_click` est interdit dans les lignes d'une liste virtuelle, qui reste alors vide. Corrigé par la PR 4.
- Lecture seule existante : `--no-optional-locks`, fsmonitor coupé, `watchFolder` + délai de 1,5 s, repli toutes les 15 s. Fonctionne aussi pour un espace distant (sans watch).
- Touches : `gitkeys.js` est la table unique (exécution + aide `?`). Herdr garde ctrl/alt/cmd.
- Panneau observé : environ 117 colonnes × 24 lignes à la taille de texte actuelle.

### ASCII Magic (`kailashsr38/ascii-magic-art` 1.1.0)
- MIT (sauf 2 scènes issues de photos), aucune dépendance, JS pur, Node >= 18.
- Une scène = `meta` (cols, rows, fps, palette) + `create()` qui renvoie `(t) => { text, color }`.
- `lib/kit.js` (PRNG, bruit, fbm, dégradés, `Grid`) est portable tel quel, avec mention de licence.
- `cliff-lighthouse-night` : 192 × 108 cellules carrées, 15 i/s. Une image RGB par couches de profondeur, peinte une fois ; chaque image ajoute nuages, bateau, vagues, faisceau ; puis conversion en caractères + palette.
- Son aspect vient de `look: "dots"` : des **points en demi-teinte**, pas des lettres. Le rendu passe par un canvas navigateur (`runtime/canvas.js`), inutilisable dans un mod.
- Conclusion : reprendre le modèle (couches, temps → image, quantification), réécrire la sortie.

### Thèmes
- 24 thèmes système + 1 thème utilisateur (`forest-night`) = **25** détectés. 5 sont clairs : catppuccin-latte, flexoki-light, lupine, rose-pine, white.
- Tokyo Night : les 8 valeurs du brief correspondent au `colors.toml` installé.
- Miasma : fond `#222222`, texte `#c2c2b0`, vert `#5f875f`, olive `#78824b`, ocre `#c9a554`, orange `#b36d43`, brun `#685742`. **Aucun bleu** (`cyan` = ocre) : l'eau devra se distinguer par la lumière et la texture.
- vantablack, white et solitude sont (quasi) monochromes : la scène doit tenir sans couleur.
- Les palettes intégrées (Teal, Gothic, Dungeon, Forest, CRT) et les thèmes Custom sont aussi sélectionnables, hors des 24.

### Clients Git et commandes
- SourceTree : barre latérale = espace de travail, branches, distantes, tags ; historique filtrable par branche (docs Atlassian).
- Fork : liste de commits et changements locaux présentés séparément ; stashes dans la liste de commits. lazygit : `tab` bascule indexé / non indexé d'un fichier.
- Les pages consultées ne décrivent pas la position exacte des volets de SourceTree.
- `git status --porcelain=v2 --branch --show-stash` donne en un appel HEAD, branche, upstream, avance/retard, stashes et fichiers. La doc garantit la stabilité de v1, pas de v2 ; ignorer les en-têtes inconnus.
- Sur ce petit dépôt, status, log, show, stash : 1 à 5 ms chacun. Grands dépôts : non mesuré.

## 2. Contraintes acquises (brief)
- Positions des informations Git identiques quel que soit le thème.
- Skin sans effet sur les cadres et le texte de cet environnement ; un seul système de thèmes, l'existant. Révisé le 2027-01-01 : le skin choisit comment la scène est dessinée ([ADR 0002](../adr/0002-one-scene-five-profiles.md)).
- Animations coupées : une image représentative fixe de la même scène.
- Le graphe ne montre que des données Git réelles.
- Scènes originales ; fichiers Omarchy jamais modifiés.
- Ajouter une scène ne touche pas au dashboard.

## 3. Décisions acceptées

### D1. Rendu mixte (Q1)
- Demi-teinte fine, tramage et dégradés de densité : ciel, arrière-plan, eau, ombres.
- Caractères ASCII et symboles Unicode lisibles : sujets principaux et petits détails (fenêtres, étoiles, roseaux, grenouilles).
- Un sujet doit être reconnaissable immédiatement. Ni bruit aléatoire, ni motif répétitif.
- Priorités : qualité de l'illustration, profondeur, lisibilité.

### D2. Prototype avant de choisir l'architecture (Q2)
- Jetable, hors dépôt, seconde instance isolée ; ni la config ni les données existantes ne sont touchées.
- Compare : fond fixe + zones natives, image animée pré-calculée, redessin par timer, et une approche hybride.
- Mesure : CPU au repos et animé, mémoire, images/s et régularité, latence, changement de thème, redimensionnement, réactivité du dashboard, animations coupées.
- Critères : stabilité, qualité visuelle et sobriété avant le nombre d'images/s.
- Résultats documentés avant le choix définitif.

### D3. Lecture seule (Q3)
- Inspection, copie de hash, ouverture des outils de commit existants.
- Hors périmètre : stage, unstage, commit, checkout, stash, fetch, push.
- Limite connue, à ne pas modifier ici : le commit du mod Herdr `changes` fait `git add -A` et ignore donc la sélection indexée. À traiter dans un futur chantier « opérations Git ».

### D4. Un environnement, deux modes (Q4)
- Communs : en-tête du dépôt, scène, palette, dimensions, navigation, moteur d'animation.
- Seule la zone centrale change entre Changes et Git tree.
- `[Changes]` et `[Git tree]` restent en haut et ouvrent directement leur mode.
- Changer de mode ne réinitialise pas l'animation.
- Positions stables dans chaque mode, quel que soit le thème.

### D5. Scène plein fond et zones de sécurité (Q5)
- La scène couvre tout le panneau ; les infos Git sont dans des cadres de verre, à position fixe. Révisé le 2026-12-31 : elle occupe vraiment tout le panneau (la tour en prend toute la hauteur, la ville passe sous la liste) et bouge aussi sous les cadres, même quand un diff recouvre la zone dégagée.
- Une grande zone dégagée est réservée au sujet principal.
- Les zones de sécurité font partie de l'architecture : le dashboard les définit, chaque scène les reçoit, et un test vérifie que son sujet y tient.
- Rien d'animé ne passe devant les infos ni ne réduit le contraste du texte.

### D6. Choix de la scène (Q6)
- Un thème Omarchy connu a sa scène ; `forest-night` a la sienne (25e).
- Un thème Custom garde la scène de son thème d'origine, avec ses propres couleurs. L'origine est enregistrée explicitement, persiste après redémarrage, et n'est jamais déduite du nom ou des couleurs.
- Custom créé de zéro, palettes intégrées (Teal, Gothic, Dungeon, Forest, CRT) et thèmes inconnus : scène de repli neutre, originale et finie, soumise aux mêmes règles que les autres.

### D7. Animation hybride (Q7)
- Fond fixe pré-calculé + planches d'étapes pour les zones mobiles, dans une vue imbriquée.
- Une horloge centrale ; 8 i/s est un **maximum**. Un battement sans changement ne redessine rien.
- Durée de boucle propre à chaque zone ; événements rares déclenchés irrégulièrement.
- Chargement différé, partage, remplacement des images : règles et chiffres dans [animation-benchmark.md](animation-benchmark.md).
- L'horloge s'arrête quand l'onglet n'est pas actif (`spaces()[].tabs[].active`) ou la fenêtre cachée.

### D8. Composition commune (Q8)
```
┌ en-tête du dépôt ──────────────────────────────────┐
│ ┌───────────────────────┐                          │
│ │                       │      zone dégagée        │
│ │  liste principale     │      (sujet, ~40 %)      │
│ │  (commits / fichiers) │ ┌──────────────────────┐ │
│ │                       │ │ détail               │ │
│ └───────────────────────┘ └──────────────────────┘ │
└ touches ───────────────────────────────────────────┘
```
- L'illustration n'est **pas** confinée à la zone dégagée : le panorama continue derrière et entre les cadres, avec profondeur et continuité.
- Seuls les éléments importants évitent les cadres.

### D9. Agrandissement du détail (Q9)
- À la demande, le cadre de détail recouvre la zone dégagée pour lire un diff. Seule exception à la règle du sujet visible.
- `Esc` rend exactement : commit et fichier sélectionnés, position de défilement, mode. Rien n'est réinitialisé.

### D10. Vrai graphe Git (Q10)
- Supprimés : mineur, portes, coffres, strates, minimap.
- Couloirs de branches colorés, liens parent/enfant exacts, nœuds, merges et tags clairement identifiables, étiquettes de branches lisibles.
- Aucune approximation artistique de la structure.
- Les touches de navigation restent, sauf celles propres à la minimap.

### D11. Origine des thèmes Custom (Q11)
- Un seul champ, `sourceTheme` ; la scène s'en déduit. Pas de `sceneId` : deux champs pourraient se contredire, et une scène ajoutée plus tard doit profiter aux Custom existants.
- Custom existants sans origine : scène de repli, avec un réglage dans l'éditeur.

### D12. Petites fenêtres (Q12)
- Ordre de repli : le détail s'ouvre à la demande, puis la zone dégagée disparaît. Liste et en-tête restent.
- Seuils calculés sur les dimensions réelles du panneau, jamais sur le thème.
- Sans zone dégagée, présentation propre : rien de coupé ni de superposé.

### D13. En-tête (Q13)
```
~/Projects/herdr-ascii   main → origin/main ↑0 ↓0   HEAD 704f3ba · 2 h
3 staged · 2 modifiés · 7 non suivis · 1 stash            [REBASE 2/5]
```
- Deux lignes permanentes dans les deux modes.
- États spéciaux dans un emplacement réservé, vide sinon ; rien d'autre ne bouge.
- Plusieurs états : le plus urgent est affiché, avec `+N` ; le survol ou un clic donne la liste. Ordre : conflits, rebase, merge, cherry-pick, revert, bisect, HEAD détachée.

### D14. Mode Git tree (Q14)
- Liste : graphe, étiquettes de branches et tags, message, auteur, âge, hash court. Première ligne « changements non commités » s'il y en a, vers le mode Changes.
- Détail dès la sélection : message et hash complets, auteur, date, parents, fichiers avec `+/-`. `Entrée` sur un fichier : diff agrandi.
- Sélectionner un commit ne met à jour que le détail ; la scène continue.
- Merge : premier parent par défaut ; parents sélectionnables ; le parent comparé est nommé ; en changer actualise statistiques et diff.

### D15. Mode Changes (Q15)
- Conflits en tête s'il y en a, puis staged, unstaged, untracked.
- Un fichier présent en staged et unstaged a deux lignes, chacune avec son état et son diff. Jamais fusionnés.
- Fichier binaire ou trop gros : résumé.

### D16. Références (Q16)
- À la demande : `b` branches (avec avance/retard), `t` tags, `s` stashes. `Entrée` va au commit.

### D17. Touches (Q17)
- Conservées : `j/k`, `/`, `b`, `t`, `n/N`, `g`, `h`, `r`, `?`. Ajoutées : `1`/`2`, `Tab`, `Entrée`, `Échap`, `y`, `s`. Supprimées : `o`, `z`, `←`, `→`.
- Précisé par la PR 4 : `u/U`, `</>`, `+`, `a`, `G` restent aussi ; `p` choisit le parent comparé ; `c`, `d` et `m` disparaissent (centrage de la minimap, détail toujours accessible, chargement automatique).
- Ajoutée ensuite : `v`, la visibilité du décor, de 0 à 100 % (niveaux nommés : plein, doux, discret, caché), gardée dans `ascii.scenery`. Un bouton tout à droite de la ligne du bas montre la touche et le niveau ; le curseur est dans les paramètres (`ctrl-shift-s`, Look). Une seule valeur pour tous les skins et pour Git, Usage et Images, qui montrent la même image. C'est un voile de la couleur du fond posé sur la scène : le texte ne peut qu'y gagner. Caché, rien n'est dessiné et l'horloge attend.
- Ajoutée ensuite : `V`, la visibilité des panneaux, avec les mêmes niveaux, gardée dans `ascii.panels`. Elle efface ce qui est posé sur la scène, pour mieux la voir ; sous 100 %, le texte peut passer sous 4,5:1, c'est le choix de la personne. Les boutons du thème restent toujours pleins. À 0, les panneaux ne sont plus là : on ne peut pas cliquer sur ce qu'on ne voit pas.
- À 30 % des panneaux ou moins (`ALONE`), la scène est **vue seule** : elle prend tout le panneau, en couleurs vives, sans partie calmée. Derrière les panneaux, c'est la même image, calmée sous le texte et vive dans la zone dégagée.
- Ajoutée ensuite : `c`, la scène du thème, et son bouton `scene 1 2` à gauche des deux autres : un clic sur un numéro y va directement. Chaque thème peut en avoir plusieurs (`SCENES`, `scene/index.js`) ; avec une seule, pas de bouton. Le choix est gardé par thème (`ascii.scene.picks`). L'ancienne composition avec la lune à droite, faite pour la zone dégagée, est retirée : la personne préférait les deux autres.
- Tokyo Night a deux scènes : la baie, grande lune à gauche et tour à droite, et la **fenêtre** (`scene/scenes/tokyo-window.js`), où une personne fume accoudée au rebord. Réglage « Cat » : un chat l'accompagne. Il regarde la ville, balance la queue, se tourne vers son maître, et dort environ la moitié du temps. La personne, la fumée et le chat sont des calques (`layers`, `scene/build.js`) posés sur tout ce qui bouge dehors. Seules leurs silhouettes sont éclairées ; le vert des yeux n'est employé nulle part ailleurs dans l'image fixe.
- Un bouton a sa propre couleur, `action`, une par thème (`actionOf`, `base/inks.js`) : une des couleurs vives de sa palette que rien d'autre n'utilise, le cyan d'abord ; si aucune ne convient, la teinte la plus éloignée de toutes celles du thème. Toujours lisible à 4,5:1. Les touches du thème sont en plus sur une pastille pleine.
- Même touche, même sens dans les deux modes. `Tab` ne perd jamais la sélection.

| Contexte | `j/k` | `Entrée` | `Tab` | `Échap` |
|---|---|---|---|---|
| Liste | ligne | va au détail | va au détail | ferme l'environnement |
| Détail | fichier, ou défile le diff | agrandit le diff | revient à la liste | revient à la liste |
| Diff agrandi | défile | – | – | réduit, position rendue |
| Boîte `b` `t` `s` `/` `+` | texte ; `↑/↓` pour choisir | va au choix | – | ferme la boîte |
| Aide `?` | – | – | – | ferme l'aide |

### D18. Signaux Git vers la scène (Q18)
- Nouveau commit : événement unique. Merge : variante plus marquée. Changements non commités : ambiance légère.
- Uniquement sur changement réel ; jamais rejoués par un rafraîchissement, un changement de mode ou une réouverture.
- La scène est aussi belle sans signal, et sa composition ne change jamais. La sélection ne se voit que dans le graphe.

### D19. Instance unique (Q19)
- Un seul environnement, en onglet ou en overlay. Changer de mode garde l'horloge, la scène, les ressources et l'état.
- Jamais deux boucles d'animation.

### D20. Espaces et ressources (Q20)
- Un environnement par espace, avec son dépôt et sa navigation. Une seule horloge active : celle de l'espace affiché.

| Portée | Contenu |
|---|---|
| Propre à chaque espace | dépôt, mode, sélection, défilement, focus, données Git en cache |
| Partagé entre espaces | fichiers de la scène (fond, planches), palette, dernier commit vu par arbre de travail |
| Scène active seulement | horloge, étape courante, événement en cours |

- La limite de 80 Mo reste obligatoire, y compris après plusieurs changements de thème et d'espace.

### D21. Activité pendant l'absence (Q21)
- Au retour, une seule animation, quel que soit le nombre de commits. Elle représente l'activité détectée, pas chaque commit.
- Checkout, amend et rebase ne produisent aucun événement.

### D22. Anciennes mini-scènes (Q22)
- Les cartes du sélecteur de thème montrent la vraie scène du thème, petite et fixe (`scene/store.js`, `cards`). L'ancien `scenes.js` a disparu.

### D23. Validation artistique obligatoire (Q23)
Pour Tokyo Night, Miasma et toutes les suivantes :
1. **Illustration fixe** : composition, proportions, détails, couleurs, reconnaissance du sujet, zones de sécurité. Approbation de l'utilisateur **avant** toute animation.
2. **Animation** : mouvements, effets d'ambiance, signaux Git. Seconde approbation.

Exception du 2026-12-31 : pour Tokyo Night, l'utilisateur a demandé de livrer et de fusionner une fois testé, en la suivant dans son Herdr. La règle reste entière pour Miasma et les suivantes.

Révisé le 2027-01-01 : l'utilisateur a refusé cette animation, trop organique. Tokyo Night est refaite en caractères et repasse par les deux étapes. Image fixe approuvée dans les cinq skins le même jour ; animation soumise ensuite.

Les concepts des 23 autres scènes sont approuvés en liste avant leur développement. Même exigence pour toutes : identité propre et mouvements adaptés au sujet, jamais une variation de couleurs ni une illustration générique.

## 4. Idées rejetées
- Colonne permanente des branches : prend la place de la scène ou des messages.
- Images animées GIF/WebP, redessin complet par timer, couches de texte natives : voir le banc d'essai.
- Composition panoramique en haut : une dizaine de lignes de liste seulement, effet bandeau.
- `sceneId` enregistré dans le thème Custom.
- Reprendre le composant navigateur d'ASCII Magic : canvas/DOM absents d'un mod.
- Bandeau ou colonne pour la scène : art perçu comme posé à côté de Git.
- Actions Git dans ce chantier.
- Deviner la scène par mots-clés dans le nom du thème (comportement actuel de `sceneFor`).

## 5. Questions ouvertes
Aucune décision en attente avant la liste des concepts des 23 autres scènes.

À mesurer pendant le développement : écran réel à 144 Hz, latence clavier, grands dépôts, mémoire après changements de thème.

## 6. Contrat technique (approuvé)

### Modules
Tous sous `ascii/mods/ascii/`. « Pur » = sans import `herdr`, testé sous node.

| Module | Rôle | Pur |
|---|---|---|
| `git/read.js` | arguments git en lecture seule et analyse (repris de `gitdata.js`) | oui |
| `git/repo.js` | état d'un dépôt : chargement, surveillance, cache, annulation | non |
| `git/graph.js` | commits → couloirs, liens, nœuds, sans plafond de couloirs | oui |
| `git/signals.js` | ancien et nouvel état → signaux à jouer | oui |
| `base/layout.js` | taille du panneau → cadres, zone dégagée, repli | oui |
| `base/keys.js` | table contexte × touche, aide comprise | oui |
| `git/rows.js` | données Git → lignes des listes, du détail et des diffs | oui |
| `base/inks.js` | couleurs du thème, lisibles sur les cadres ; niveaux de visibilité | oui |
| `scene/scenery.js` | la scène derrière Git, Usage et Images : taille, vue, visibilité, bouton | non |
| `git/environment.js` | vue racine : mode, sélection, focus | non |
| `git/tree.js`, `git/changes.js`, `git/detail.js`, `git/head.js`, `git/boxes.js`, `ui/frame.js` | cadres | non |
| `scene/kit.js` | bruit, temps, tramage, grille → SVG | oui |
| `scene/build.js` | scène + palette + taille → images et position des acteurs | oui |
| `scene/cells.js` | matières → caractères : formes, trames, braille, SVG | oui |
| `scene/profiles.js` | un profil par skin | oui |
| `scene/motion.js` | la partition, et comment chaque skin la joue | oui |
| `scene/glyphs.js` | contours des caractères, générés par `tools/scene-glyphs.py` | oui |
| `scene/draw.mjs` | les mêmes images, faites par Node et écrites sur le disque | oui |
| `scene/store.js` | images sur le disque et en mémoire, clés, dessin | non |
| `scene/ahead.js` | prépare la scène avant l'ouverture | non |
| `scene/stage.js` | vue imbriquée : horloge, événements, arrêt et reprise | non |
| `scene/index.js` | thème → scène, repli compris | oui |
| `scene/scenes/<slug>.js` | une scène par fichier | oui |

Un panneau ne connaît que `scene/scenery.js`, qui donne à `stage.js` taille, zone dégagée, cadres, palette et signaux. Ajouter une scène = un fichier dans `scene/scenes/` et une ligne dans `scene/index.js`.

L'actuel `layoutLanes` regroupe des branches au-delà de 6 couloirs : il ne convient pas à un graphe exact, d'où `git/graph.js`. Les liens sont tracés en vecteur (`paint_path`), ligne par ligne de la liste.

### Contrat d'une scène
```js
export default {
  id: "tokyo-night",
  pose: 212,                                    // battement de l'image représentative
  compose({ w, h, clear, p }) {           // en cellules ; p : palette du thème
    return {
      subject: { x, y, w, h },                  // tient dans `clear`
      *paint(g) {},                             // image fixe, sur toute la grille ; rend la main souvent
      sprites: { train: { w, h, steps, draw(g, step) } },
      actors: [{ sprite, x, y, period, every, step(t), alpha(t), dx(t), dy(t) }], // de l'arrière vers l'avant
    };
  },
};
```
- Aucune couleur propre : seulement celles du thème et leurs mélanges (testé avec un thème gris).
- Déterministe : même taille, même palette, même image. Chaque mouvement est une fonction pure du battement ; sa boucle se ferme donc par construction.
- `clear` vient de `base/layout.js` (`view`) : là où se tient le sujet, même quand un cadre le recouvre. Le reste de la scène, mouvements compris, occupe toute la grille.
- Hors de `clear`, le décor reste à mi-chemin au plus entre le fond et le texte du thème (`SCENERY`) : c'est ce qui permet des cadres transparents. Le cadre du détail, qui peut passer devant le sujet, est plus dense (`thick`). Opacités : 50 % et 73 %.
- Déplacer ou faire varier l'opacité d'une petite image coûte moins cher qu'une planche d'étapes : `steps` ne sert qu'à ce qui change de forme.
- L'image représentative est l'étape `pose` des mêmes acteurs, peinte dans l'image fixe.
- Cellule de 4 px, agrandie sur les grands panneaux pour rester sous environ 42 000 cellules.
- L'image fixe est écrite deux fois : entière à 40 % de sa taille (vue à travers les cadres) et nette autour de `clear`. Une lueur (`soft`) est gardée au quart de sa taille.
- Ajouter une scène : un fichier dans `scene/scenes/`, une ligne dans `scene/index.js`.

### Scène en caractères
```js
export default {
  id: "tokyo-night",
  letters: true,
  compose({ cols, rows, clear }) {              // en caractères de 1 x 2
    return { subject, places, *paint(s, p) {} };      // en échantillons : 3 x 6 par caractère, carrés
  },
};
```
- La scène ne nomme que des matières et des lumières ; le profil du skin choisit le caractère. Un skin inconnu est dessiné en ASCII.
- ASCII et Rogue : caractères imprimables sur 7 bits seulement. DOS : 16 couleurs au plus.
- Caractère de 4 x 8 px, agrandi pour rester sous environ 21 000. Mêmes règles de contraste (`SCENERY`), de couleurs et de poids (1 Mio) que les autres scènes.
- Mouvement (`scene/motion.js`) : **une seule partition, cinq façons de la jouer**. Vent, lumières de la tour, météore, engin, pétales, passants, cadre sur la lune, balayage, grimpeur et bête arrivent au même endroit et au même battement dans tous les skins ; changer de skin continue le même moment. Le skin choisit les caractères, la forme et la cadence : 4 redessins par seconde, 2 pour DOS et Rogue.
- Tout bouge par caractères entiers : ni glissement, ni fondu (demande de l'utilisateur).
- Une seconde image de la zone dégagée (`alt`), vue à travers des trous qui se déplacent, suffit aux grands effets : pas de planche par étape.
- La scène ne donne que des lieux (`places` : lune, tour, nuages, rue), tous facultatifs.

### Horloge
- Un seul timer, 125 ms, dans `stage.js`. Il ne notifie que si quelque chose change. Les mouvements lents changent un battement sur deux (4 i/s) ; seuls les rapides (`every: 1`) vont à 8.
- En pause si : onglet ou espace inactif, fenêtre cachée, animations coupées. Ouvrir un détail ou un diff, changer de mode ou de taille ne l'arrête pas.

### Changement de thème, de skin ou de taille
L'image est prête avant l'ouverture. Dans la barre d'onglets, `scene/ahead.js` fait dessiner par Node (`scene/draw.mjs`) la scène du moment à la dernière taille du panneau, puis la fait lire par Herdr hors de vue : elle est dans la première image du panneau. Quand l'apparence ne bouge plus depuis 2 s, les autres skins et tous les thèmes de la bibliothèque sont dessinés sur le disque : un thème ajouté plus tard en profite sans rien déclarer. Sans Node, Herdr dessine par tranches, plus lentement, et rien n'est fait d'avance pour les autres thèmes. Annulable. L'ancienne scène continue de bouger, étirée à la nouvelle taille s'il le faut, jusqu'à ce que la nouvelle soit prête dessous. Un dossier par image, nommé d'après ce qu'elle montre et jamais réécrit ; au-delà de 120, les plus anciens partent. Herdr ne libère pas une image lue : la mémoire dépend des apparences vues, pas de celles dessinées. Une préparation dont la vue s'est fermée expire au bout de 2,5 s. Échec : fond uni du thème, dashboard intact.

### Signaux déjà traités
- Mémoire persistante par arbre de travail (machine + dossier git) : branche et hash de HEAD.
- Signal seulement si la branche est la même et que l'ancien HEAD est un ancêtre du nouveau. Checkout, reset, amend et rebase : aucun signal.
- Plusieurs commits d'un coup : un seul signal, « merge » si l'un d'eux est un merge.
- La mémoire est écrite avant de jouer l'animation : jamais deux fois.
- Première visite d'un dépôt : on mémorise sans jouer.

### Données Git
- `status` v1 (stabilité garantie), `stash list`, dossier git pour merge/rebase, `for-each-ref` pour les branches.
- Relecture seulement si le dossier change, au plus toutes les 1,5 s ; repli toutes les 15 s, uniquement visible.
- Détail et diff lus à la sélection, avec léger délai, annulés si la sélection change, mis en cache par hash.
- Diff limité à 1 Mio ou 5 000 lignes ; au-delà, résumé.
- Une réponse identique à la précédente ne redessine rien.
- `exec` rend au plus 8 Mio ; historique lu par tranches.
- Noms de références complets (`--decorate=full`) : une branche locale `origin/x` n'est jamais prise pour une distante.
- Clone partiel : le dernier commit connu est marqué `grafted`. Ses parents existent mais ne sont pas sur le disque ; l'interface le dit, sans le présenter comme une racine ni comparer ses fichiers à rien.
- Parent pas encore chargé : sa ligne reste ouverte vers le bas.
- Les réglages git de la personne (signatures, couleurs, diff externe…) ne changent pas ce qui est lu.
- Mesuré dans le moteur JS de Herdr : graphe de 300 commits 1 ms, de 10 000 commits environ 40 ms ; diff de 4 900 lignes 4 ms.
- Mesuré à l'écran (PR 4), dépôt de 12 000 commits et 919 branches : 41 lignes dessinées en 5 à 8 ms, 19 ms au pire (ramasse-miettes). Dépôt synthétique aux fichiers minuscules : un grand arbre de travail reste non mesuré.
- Les stashes plus anciens que `stash@{0}` ne sont pointés par aucune référence : ils sont donnés à `git log` comme départs supplémentaires.

### Découpage en PR
Chaque PR est utilisable seule, sur une branche `claude/…`, avec la CI verte. L'utilisateur fusionne. Une PR ne commence pas en contournant la validation dont elle dépend.

| PR | Contenu | On peut vérifier |
|---|---|---|
| 1 | Documentation, glossaire, ADR | ces textes |
| 2 | `sourceTheme` des thèmes Custom | l'origine survit au redémarrage |
| 3 | Données Git et graphe (purs) | tests |
| 4 | Environnement unique : deux modes, cadres, touches, fond uni ; retrait du donjon et de la minimap | le dashboard complet, sans art |
| 5 ✓ | Moteur de scènes et scène de repli | animation, pause, mode fixe, mémoire |
| 6 ✓ | Tokyo Night | l'image fixe, puis l'animation |
| 6 bis | Tokyo Night en caractères, un profil par skin | l'image fixe dans les cinq skins ; l'animation ensuite |
| 7 | Miasma | l'image fixe, puis l'animation |
| 8 | Signaux Git | un commit réel déclenche un seul événement |
| 9 et + | Les 23 autres scènes, par lots de 3 ou 4 | chaque scène |

### Critères de validation
Automatiques, en CI :
- graphe : chaque lien parent/enfant du dépôt de test est présent, aucun en trop ; octopus, racines multiples, plus de 6 branches ;
- cadres identiques pour tous les thèmes, à 8 tailles de panneau, sans chevauchement ;
- pour chaque scène et taille : sujet dans la zone dégagée, boucle fermée, budget respecté, fichiers sous 1 Mio, couleurs issues de la palette ;
- contraste du texte sur les cadres : 4,5:1 au moins, thèmes clairs compris ;
- aucune touche en double dans un contexte ;
- signaux : commit, merge, pull, amend, checkout, réouverture.

En local, avec Herdr :
- protocole mémoire et CPU de [animation-benchmark.md](animation-benchmark.md), pour chaque scène ; cible CPU : 5 % d'un cœur ;
- `tests/check-roles.sh`, captures par scène, animée et fixe ;
- dépôt d'au moins 10 000 commits : premier affichage et défilement sans blocage.

Par l'utilisateur : image fixe, puis animation, de chaque scène.
