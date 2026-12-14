# RETRO Defense — Direction artistique

Document de référence du studio. Tout le code de rendu, d'animation et de son le suit. Les valeurs chiffrées vivent dans `src/theme.ts` (rendu) et `GAME_CONFIG` (moteur) : ce document en donne l'intention.

## Piliers
1. **Lisible en 200 ms** : chaque entité se reconnaît à sa silhouette et à sa couleur, même en périphérie. Les effets ne masquent jamais une menace.
2. **Du poids et du répondant** : toute action du joueur produit un retour visuel, haptique et sonore en moins de 50 ms.
3. **Le marché est vivant** : le token et sa variation s'affichent à chaque vague ; la baisse est rouge, la hausse verte, l'absence de donnée « n/d ».
4. **Arcade néon, 100 % original** : formes géométriques maison (aucune référence à un jeu existant), synthwave violet nuit.

## Palette et lumière
- Fond violet nuit `#0A0716`, panneaux `#150F2B`. Néons : cyan `#3DF2C3` (joueur, robots), magenta `#FF4DD8` (titres, combos), or `#FFD84B` (score, record), rouge `#FF4D6D` (danger, baisse).
- **Lumière principale unique, en haut à gauche** (vecteur écran −0,6 ; −0,8) : faces avant éclairées, faces latérales (bas/droite) assombries à 45 %, reflet spéculaire en haut à gauche de chaque volume.
- **Rim light néon** : contour de la couleur de l'entité, 2 px, toujours au premier plan.
- **Profondeur atmosphérique** : les couloirs du fond sont plus petits, plus sombres et brumeux (brouillard violet cumulé).

## Principes d'animation (durées en ms)
- **Anticipation** : bannière de vague qui grossit à 108 % avant de se poser (260) ; dolly caméra avant l'arrivée du boss.
- **Squash & stretch** : apparition des robots en rebond (easeOutBack, 260) ; ailes du Volant ±22 % à 9 Hz ; recul du laser (150).
- **Follow-through** : débris d'explosion qui retombent et rebondissent (560 ± 30 %), popups « +10 » qui montent puis s'estompent (850).
- **Courbes** : entrées en easeOutCubic, sorties en easeInCubic, retours caméra en easeInOutSine. Rien de linéaire sauf les défilements.
- Éclair de dégâts 90, limité à un toutes les 190 ; secousse 240 à 800 selon la gravité, amortie en (1−t)².

## Règles caméra
- Plateau vu d'une caméra basse : le fond du plateau est réduit à 78 % de l'avant ; horizon néon au-dessus.
- Mouvements de caméra = zoom et recentrage uniquement (jamais de rotation pendant la partie), pour que **l'appui reste exact** : la projection et la caméra sont inversées pour chaque appui (testé).
- Push-in de vague : zoom 1,00 → 1,05 → 1,00 (900). Dolly du boss : zoom 1,22 vers le boss (450), maintien (350), retour (700). Victoire : léger recul et bascule (1 200). Défaite : glitch puis extinction cathodique (900).

## Son
- Chiptune original généré par script (`scripts/audio/synth.js`), mono 22 050 Hz. Crête max −3 dBFS, effets entre −12 et −6 dBFS, musique à −18 dBFS sous les effets. Son et Musique désactivables séparément.

## Budget de performance (téléphone Android milieu de gamme, 16,6 ms par image)
| Effet | Budget | Qualité Basse |
|---|---|---|
| Plateau en perspective (matrice précalculée) | 1,0 ms | conservé |
| Horizon animé, soleil, montagnes | 0,8 ms | statique, sans grille animée |
| Volumes (faces extrudées, reflets) | 2,0 ms | 1 couche au lieu de 3, sans reflet |
| Brouillard par couloir | 0,3 ms | désactivé |
| Halo des lasers (flou) | 1,0 ms | trait simple |
| Débris 3D (pool 128) | 1,0 ms | pool limité à 48 |
| Soucoupe 3D (≈ 80 segments) | 0,6 ms | conservée, sans fil de fer arrière |
| Interface (Reanimated, thread UI) | 0 ms JS | animations d'entrée conservées |
Règle d'or : aucune allocation par image (formes, peintures, matrices et pools créés une fois).
