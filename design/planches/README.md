# Planches de design

Une planche est un style complet, cadré avant toute app : ses couleurs, ses polices, ses règles
et **tous** les composants dont nos apps ont besoin. On choisit une planche, puis on refait une
app avec ses composants. L'apparence actuelle des apps n'entre pas dans la planche.

Méthode inspirée du process de Kem (Glitch Cat Club) : un seul fichier de tokens dont on change
le premier bloc, une planche qui montre chaque composant, des règles courtes écrites sur la
planche. Rien n'est copié de ses fichiers (son dépôt n'a pas de licence).

## Ce que contient une planche

Le balisage est **commun** à toutes les planches : une planche ne change que ses tokens et son
habillage. C'est ce qui prouve qu'une app peut être refaite à partir des seuls composants.

| Fichier | Rôle |
|---|---|
| `commun/composants.html` | balisage de tous les composants, le même pour chaque planche |
| `commun/refonte.html` | un écran de chaque app (Aevum, cockpit, MailMerger), données fictives |
| `commun/mise-en-page.css`, `commun/refs/` | grille de la planche, captures « avant » |
| `<planche>/tokens.css` | bloc à personnaliser (fond, couleurs, polices), valeurs calculées, rôles, échelles |
| `<planche>/planche.css` | habillage de tous les composants ; aucune couleur en dur, uniquement `var(--…)` |
| `<planche>/hero.html`, `fondations.html` | en-tête et fondations propres à la planche |
| `<planche>/planche.json` | polices, titres des sections, textes de la refonte, réglages des contrôles |
| `<planche>/planche.html`, `refonte.html` | générés par `python3 build.py <planche>` |
| `<planche>/*.jpg` | rendus 2x pour relire sur téléphone |

Nouvelle planche : copier un dossier, changer `tokens.css`, `planche.css`, `hero.html`,
`fondations.html` et `planche.json`, puis `python3 build.py <planche>` et `node check.mjs <planche>`.

## Inventaire commun (tiré d'Aevum, MailMerger et du cockpit)

- **Actions** : principal, envoi (go), secondaire, refus, lien souligné, bouton rond, survol, chargement, désactivé.
- **Saisie** : champ, en saisie, en erreur, liste, recherche, zone de texte, case, interrupteur, segments, variables à insérer, dépôt de fichier, curseur, molettes.
- **Statuts** : pastilles (mot + signe), points d'état, score sur 100, compte à rebours, barres, étapes d'un run, parcours latéral.
- **Conteneurs** : carte, carte sélectionnée, tuile, citation, messages info / ok / attention / erreur, bandeau « À toi », toast, modale, état vide, journal.
- **Navigation** : barre du haut, onglets, fil d'Ariane, pages, barre mobile.
- **Données** : tableau, avatar, chiffres clés, clé-valeur, semainier, barres, graphique en pétales.

## Contrôles (`check.mjs`, sans appel de modèle)

`node check.mjs <planche>` lit les réglages de `planche.json` (`controles`) et vérifie :
T1 riso : trames et surimpressions recalculées depuis le bloc à personnaliser ; palette : nombre
de couleurs au plus `couleurs_max` · T2 aucune couleur en dur hors de `tokens.css` · T3 aucune
bordure de contour si `bordures` vaut faux · D1 toute couleur rendue est un token · D2 contraste
WCAG (4,5, ou 3 pour le gros texte) · D3 les tokens de `texte_interdit` ne portent pas de texte ·
D4 `polices_max` polices au plus · D5 aucun débordement · D6 seuls les arrondis de `rayons` ·
D7 aucun texte centré si `texte_centre` vaut faux. `node check.mjs --self-test` prouve que chaque
contrôle attrape sa faute connue (`fixtures/fautes/`). Rendu :
`node render.mjs riso/planche.html sortie.png 1600 2`.

## Planches

| N° | Planche | État |
|---|---|---|
| 01 | Riso : trois encres (bleu, rose fluo, jaune) sur papier naturel, surimpressions, grain, repérage décalé, aucun cadre | validée |
| 02 | Bauhaus : rouge, bleu, jaune et noir sur papier crème, Jost en minuscules, filets noirs de 3 px, aucun arrondi ; un statut se lit par sa forme (cercle ok, triangle à vérifier, carré refusé) | validée |
| 03 | Suisse éditorial : blanc, noir, gris et un seul rouge, Inter Tight, grille de 12 colonnes visible, filets fins, tout aligné à gauche | validée |
| 04 | Typo expérimentale : orange et noir, Anybody poussée de la largeur 50 à 150 dans le même mot, texte en serif (Newsreader), étiquettes [entre crochets], dessin au trait | contrôles verts |
| 05 | Naïf : crème, feutre noir et cinq couleurs franches, bords tracés à la main (rayons irréguliers), Gluten, Mali et Caveat, petits dessins | contrôles verts |
| 06 | Signalétique : gris de quai, panneaux cernés de 3 px, vert pour passer, rouge-orange pour « maintenant », une seule police (Hanken Grotesk), horloge et tableau des départs | contrôles verts |
| 07 | Widgets : fond graphite, tuiles noires arrondies (34 = 24 + 10), panneaux de couleur vive, chiffres en très grand, Geist | contrôles verts |
| 08 | Rétro : enseigne rouge brique sur crème, pilules à double filet, script Yellowtail pour accueillir, bandeau jaune défilant, ombres en trame de points | contrôles verts |
| 09 | Op art : bleu, rouge et jaune en surimpression (multiplication) sur blanc cassé, cercles et leurs échos, Archivo très large, rouge réservé aux formes | contrôles verts |
| 10 | Isométrique : blocs en volume avec ombre noire pleine (4, 8, 14 px), capitales Anton posées sur les faces, six couleurs franches | contrôles verts |
| 11 | Bichromie : deux encres (vert profond sur rose saumon), nuances en trames de points, paysage au trait, étiquettes verticales, Outfit seule | contrôles verts |

Les planches forment un **catalogue** où l'on pioche une identité par app. Trois sont déjà
appliquées : Naïf à la démo d'[Aevum](https://octet2bis.github.io/Aevum/), Signalétique à
MailMerger, Bauhaus au cockpit de candidatures.

Suite : le bloc `planche` du Studio (agent → `check.mjs` → juge en contexte neuf → go), puis
un bloc `refonte` qui applique une planche au code d'une app.
