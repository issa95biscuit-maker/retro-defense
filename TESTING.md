# TESTING — checklist J3 (à faire sur le Seeker)

Build de test : `eas build -p android --profile preview --local` (ou `npx expo run:android` avec le téléphone branché).
Avant le build, pose `EXPO_PUBLIC_PROXY_URL` (URL du proxy Vercel, sans clé) dans `.env`.

## Accueil

- [ ] L'écran s'affiche en paysage, fond sombre, « Data by CoinGecko » en bas du panneau (le lien ouvre coingecko.com).
- [ ] La mention « Jeu basé sur des données de marché. Pas un conseil d'achat ou de vente. » est visible.
- [ ] Avec le proxy en ligne : « Niveau du jour » affiche la date, les vagues (TOKEN ±x % → nombre × type) et les bonus robots. Une valeur absente s'affiche « n/d ».
- [ ] Proxy coupé (mode avion) : « Données de marché indisponibles », « Jouer au niveau du jour » grisé, « Entraînement » marche.
- [ ] « Connecter le wallet » ouvre le wallet (Seed Vault / Fake Wallet), puis affiche l'adresse courte.

## Jeu (niveau du jour et Entraînement)

- [ ] La grille 5 × 9 s'affiche, les robots et aliens sont des formes néon (pas d'image externe).
- [ ] Le compte à rebours « 1re vague dans N s » défile, puis la bannière « Vague 1/N — TOKEN ±x % » apparaît.
- [ ] Toucher Générateur / Laser / Bouclier dans la palette puis une case : le robot est posé, l'énergie baisse, vibration légère.
- [ ] Le masque de recharge (5 s) descend sur le bouton du robot posé.
- [ ] Énergie insuffisante / recharge / case occupée : message en bas de la grille + vibration.
- [ ] Appui long sur un robot : recyclé, « +N ⚡ » (50 % du coût).
- [ ] Le Laser tire un faisceau sur l'alien le plus proche de son couloir, la barre de vie de l'alien baisse, explosion à la mort.
- [ ] Le Volant passe au-dessus du 1er Bouclier ; le Tank est lent et costaud.
- [ ] Bouton II : pause + écran Pause (Reprendre / Quitter). Mettre l'appli en arrière-plan met aussi le jeu en pause.
- [ ] Bouton ×1 / ×2 : la vitesse double.
- [ ] Si le niveau a un boss : bannière « RUG MOTHERSHIP — TOKEN ±x % », grand vaisseau doré, vibration d'alerte.
- [ ] Fluidité : pas de saccade visible avec ~20 aliens (viser 60 fps). Noter si ça rame.

## Cockpit (1 fois par partie)

- [ ] Le bouton COCKPIT s'active à partir de la vague 2 (ou automatiquement à l'arrivée du boss).
- [ ] Vue 1re personne : horizon néon, sol en grille qui défile, aliens qui grossissent en approchant.
- [ ] Toucher un alien : il disparaît, +30 pts, vibration. Un alien qui arrive à l'écran : -10 ⚡.
- [ ] Niveau avec boss : le Rug Mothership apparaît dans le cockpit (6 tirs, +150).
- [ ] Après 15 s : « Cockpit terminé », retour à la grille, message « Cockpit : +X pts · -Y ⚡ », le score a augmenté.
- [ ] Le bouton COCKPIT reste grisé ensuite.

## Résultats

- [ ] À la victoire ou à la défaite : écran Résultats avec le détail (éliminés × 10, énergie, bonus victoire 500, points Cockpit) et le total.
- [ ] Mention légale + « Data by CoinGecko » visibles.
- [ ] Rejouer relance une partie, Classement ouvre le classement du jour (ou « indisponible (n/d) »), Partager ouvre le menu de partage Android avec un texte.

## À noter pendant le test

- Modèle du téléphone, version Android, FPS ressenti, tout plantage (capture d'écran + étape).

## Score signé, classement, réglages (J4)

- [ ] Résultats d'un niveau du jour : « Connecter le wallet pour envoyer » si aucun wallet, sinon « Signer et envoyer mon score ».
- [ ] Le wallet affiche le message « RETRO Defense | date:… | score:… | wallet:… | nonce:… » (aucune transaction) ; après accord : « nouveau meilleur score du jour » (ou « reste N »).
- [ ] Refuser la signature : « Signature annulée ou refusée par le wallet. » Mode avion : « Réseau ou classement injoignable (n/d) ».
- [ ] Classement : ma ligne est surlignée « (vous) », adresses raccourcies (4…4).
- [ ] Partager : le texte contient le score, la date, le token du jour et « Data by CoinGecko ».
- [ ] Réglages : couper les vibrations (plus aucune vibration en jeu, réglage conservé après redémarrage), wallet affiché / déconnexion, version, mentions.
