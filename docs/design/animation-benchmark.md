# Banc d'essai des techniques d'animation (2026-12-30)

Prototype jetable, hors dépôt. Seconde instance de Herdr avec `HOME`, dossiers XDG, noyau `hc` et compositeur (sway sans écran, 1920×1080, échelle 1,6) séparés.
Scène d'essai : 186 × 120 cellules de 5 px (930 × 600), eau animée sur 186 × 36 cellules, faux dashboard par-dessus.
5 à 10 s de mesure par cas. CPU en % d'un cœur ; mémoire = PSS du processus ; images/s et intervalles relevés sur les présentations Wayland.

| Technique | CPU | Images/s | Intervalle p50 / p95 | Mémoire | Verdict |
|---|---|---|---|---|---|
| Rien (référence) | 1,2 % | 0 | | 105 Mo | |
| Image fixe (animations coupées) | 1,3 % | 0 | | 125 Mo | **retenu** |
| 150 éléments natifs désynchronisés | 10,5 % | 26 | 37 / 44 ms | 133 Mo | trop cher |
| 80 `.frames` sur une horloge commune | 5,2 % | 14 | 88 / 125 ms | | **bien pour les petits détails** |
| 10 `.loop` d'opacité | 6,8 % | 28 | 35 / 36 ms | | à limiter : impose environ 30 i/s |
| GIF ou WebP animé | 1,2 % | **0** | | 517 / 833 Mo (cumulé) | rejeté : ne s'anime pas (**faux**, voir la note) |
| 60 PNG échangés par timer | 20 % | 23 | 42 / 58 ms | plus de 700 Mo (cumulé) | rejeté |
| Texte recalculé par timer | 34 % | 8 | 124 / 128 ms | | rejeté |
| `paint_path` par timer | 44 % | 7 | 147 / 150 ms | | rejeté |
| Couches de texte natives (eau seule) | 17 % | 12 | 106 / 127 ms | 125 Mo | rejeté : cher et mal aligné |
| Couches de texte natives (tout) | 26 % | 16 | 81 / 122 ms | 150 Mo | rejeté |
| **Fond SVG + planches, vue imbriquée** | **4,4 %** | **8,0** | **125 / 133 ms** | 233 Mo | **recommandé** |
| Même chose sans vue imbriquée | 6,2 % | 11,6 | 86 / 94 ms | 236 Mo | la vue imbriquée évite de recalculer le dashboard |

Note du 2026-12-31 : la fenêtre du banc n'était sans doute pas active (`window().active` vaut `false` dans sway sans écran ni clavier), et Herdr met les images animées en pause dans ce cas. Avec un clavier virtuel (`wtype -s 3000000`), GIF et WebP s'animent. Leur CPU et leur mémoire ci-dessus sont donc ceux d'une image figée.

« Cumulé » : mesuré à la suite d'autres cas, donc surestimé. GPU : 1,7 % au plus dans tous les cas.

## Technique recommandée
Une planche contient les étapes d'une zone mobile, empilées dans une image SVG. Un timer déplace cette image dans un cadre. La scène est une vue imbriquée (`cx.new`) : le dashboard a été rendu **une seule fois** pendant toute la mesure.
Préparation d'une palette : environ 0,55 s, par tranches de 23 ms au plus. Retard des timers du mod pendant l'animation : p95 1 ms, max 21 ms.

## Réduire la mémoire (essai complémentaire)
Même instance, mesures à la suite (Mo, PSS) : repos 107 ; fond seul 124 ; fond + 5 petites zones 175 ; retour au repos 175 ; eau animée sur toute la largeur 291 ; retour au repos 291.

- Découper au plus juste fait passer le surcoût de **184 Mo à 68 Mo**, et le CPU de 4,5 % à 3,2 %. Les 5 zones : 24×36 cellules en 16 étapes, trois de 14×8 en 12 étapes, une de 20×12 en 8 étapes.
- Le surcoût ne suit pas exactement la surface : une part semble fixe.
- **Herdr ne rend pas la mémoire dans les secondes qui suivent la fermeture d'une scène.** Le mod n'a pas trouvé de commande pour l'y forcer. Dans un autre essai, elle est redescendue de 502 à 397 Mo après 6 s : le comportement exact du cache reste inconnu.

Règles retenues :
- une seule scène chargée, celle du thème actif, à l'ouverture de l'environnement Git ;
- mêmes noms de fichiers pour toutes les scènes (dossier voisin sous `mods/`), pour remplacer au lieu d'accumuler ;
- zones mobiles serrées autour de ce qui bouge ; grande surface d'eau = petites zones de reflets sur fond fixe ;
- planches partagées entre éléments identiques, avec un décalage de départ ;
- animations coupées : aucune planche chargée ;
- limite stricte : moins de 80 Mo de plus que Herdr au repos, vérifiée **pour chaque scène**.

Attention : les 68 Mo ont été mesurés avec une scène d'essai à 5 petites zones. Ce n'est la mesure d'aucune scène définitive.

## Protocole de vérification d'une scène
Dans l'instance isolée, panneau d'environ 930 × 600 :
1. repos 10 s, puis scène affichée 10 s : l'écart de PSS doit rester sous 80 Mo ;
2. 10 changements de thème aller-retour, puis d'espace : pas de hausse continue, et retour sous 80 Mo ;
3. animations coupées : aucune planche chargée, aucun redessin ;
4. onglet caché : aucun battement ;
5. nombre de rendus du dashboard pendant 10 s d'animation : 0.

Le point 2 n'est **pas encore démontré** avec de petites zones : avec de grandes planches, la mémoire oscillait entre 241 et 302 Mo. Si le cache de Herdr empêche de tenir la limite, le résultat sera signalé, pas la limite assouplie.

### Résultats du 2026-12-31 (Tokyo Night)
Instance isolée, 1920×1080 à l'échelle 1,6, plein écran (1200×675) sauf mention.

| Mesure | Résultat |
|---|---|
| CPU, scène animée | 4,1 % (onglet : 4,1 %) ; 0,3 à 0,8 % sans elle ou onglet caché |
| Redessins de la scène | environ 4 par seconde, 8 quand le train passe ; 0 si cachée, recouverte ou sans animation |
| Redessins du dashboard | 0 en 15 s |
| Mémoire à l'ouverture | +24 Mo (87 → 111) |
| 10 changements de thème | **+84 Mo : au-dessus de la limite de 80** |
| 16 changements de plus | encore +15 Mo, dont 9 sur les 15 derniers : la hausse ralentit sans s'annuler |

Avec un seul grand fond net, chaque changement gardait environ 13 Mo (+113 Mo après 10) : d'où l'image en deux morceaux. Herdr ne rend pas cette mémoire, même panneau fermé ; seul un redémarrage la libère. En usage normal (peu de changements de thème) on reste loin de la limite.

Non mesuré : changements d'espace répétés, GPU sous charge, batterie.

### Scène plein panneau (2026-12-31, second passage)
Même instance, panneau de 819×532 (zoom 1,1) ou 1091×614 en overlay.

| Mesure | Résultat |
|---|---|
| CPU, scène animée | 4,2 % en onglet, 4,4 % en overlay ; 0,8 % onglet caché |
| Redessins de la scène | environ 4 par seconde, aussi avec un détail ou un diff ouvert ; 0 si cachée ou sans animation |
| 10 changements de thème (6 thèmes) | +26 Mo (182 → 208) |
| Overlay et onglet en alternance pendant la préparation | la scène de la bonne taille revient à chaque fois (3 essais) |

Panneau plus petit que dans le tableau précédent : les chiffres de mémoire ne se comparent pas directement.

## Limite de Herdr à connaître
Herdr repeint toute la fenêtre dès qu'un élément change. « Ne redessiner que les zones qui changent » se traduit donc par : seule la vue de la scène est recalculée, jamais le dashboard. 8 i/s est un maximum ; si rien ne bouge à un battement, rien n'est redessiné.

## Contraintes découvertes
- Un `render` trop long est interrompu (`interrupted`, observé vers 50 ms) et la vue précédente reste affichée. Tout calcul de scène se fait hors rendu, par tranches.
- Écrire dans le dossier du mod le recharge : boucle à 97 % CPU. Les images vont dans un dossier voisin sous `mods/`, sans code.
- Hors de `mods/` (`data/`), une image réécrite sous le même nom n'est pas rafraîchie. Avec un nom par thème, la mémoire est montée à 437-534 Mo.
- Dans le dossier voisin sous `mods/`, au même nom : couleurs rafraîchies, mémoire entre 241 et 302 Mo sur 8 changements.
- `writeTextFile` refuse plus de 1 Mio. SVG en tirets ronds : 119 Ko le fond, environ 250 Ko par planche de 8 étapes.
- La boucle de `.loop` tourne vers 30 i/s et entraîne toute la fenêtre.

## Redimensionnement
Quatre tailles successives : animation maintenue à environ 8 i/s, sans hausse de mémoire. La scène d'essai était rognée, pas recomposée.

## Non mesuré
- Écran réel à 144 Hz, GPU sous charge, batterie.
- Pause quand l'onglet est caché (`window()?.visible` ne couvre que la fenêtre : à concevoir).
- Latence clavier de bout en bout (seul le retard des timers a été relevé).
- Très grands dépôts.
