# Politique de confidentialité — RETRO Defense

_Privacy policy — English version below._

Dernière mise à jour : 14 décembre 2026.

Éditeur : Ry (développeur indépendant). Contact : **[adresse e-mail de contact à compléter par Ry]**.

## En résumé

RETRO Defense ne demande ni nom, ni e-mail, ni compte. Il n’y a pas de publicité, pas d’outil de mesure d’audience et pas de pistage. La seule donnée liée à une personne est l’**adresse publique de votre wallet Solana**, et uniquement si vous choisissez d’envoyer votre score au classement.

## Données enregistrées sur votre téléphone

L’application enregistre localement, dans le stockage de l’application (AsyncStorage) :

- vos meilleurs scores (record personnel par mode) ;
- vos réglages (qualité graphique, son, musique, vibrations).

Ces données ne quittent pas le téléphone. Elles sont effacées si vous effacez les données de l’application ou si vous la désinstallez.

## Connexion au wallet (facultative)

Vous pouvez connecter un wallet Solana via Mobile Wallet Adapter. L’application reçoit alors l’adresse publique du wallet. Elle ne reçoit jamais votre clé privée ni votre phrase de récupération, et ne demande **aucune transaction** ni aucun paiement.

Pour envoyer un score, l’application demande à votre wallet de **signer un message** de la forme :
`RETRO Defense | date:AAAA-MM-JJ | score:N | wallet:ADRESSE | nonce:UUID`.
Ce message est une signature hors chaîne : elle ne déplace aucun fonds.

## Données envoyées au serveur du jeu

L’application contacte le serveur du jeu (proxy hébergé sur Vercel) pour :

- récupérer le niveau du jour et, le cas échéant, le classement ;
- envoyer un score signé, si vous le demandez.

Lors d’un envoi de score, le serveur reçoit le message ci-dessus, la signature et la clé publique (adresse) du wallet. Il conserve :

- le meilleur score du jour associé à l’adresse du wallet (classement), pendant 30 jours ;
- un compteur d’envois par jour et par wallet, et le nonce anti-rejeu, pendant 2 jours.

Le classement est **public** : il affiche le rang, le score et l’adresse du wallet sous forme abrégée. Comme toute adresse publique sur une blockchain, l’adresse complète peut être reliée à l’activité publique de ce wallet.

Le stockage du classement utilise Upstash Redis. Comme pour tout service web, l’hébergeur (Vercel) traite l’adresse IP des requêtes pour les acheminer et pour limiter le nombre de requêtes (anti-abus). Les journaux du serveur n’enregistrent que les 4 premiers caractères de l’adresse du wallet, jamais la signature.

Le niveau du jour est construit à partir de données de marché fournies par CoinGecko, récupérées par le serveur et non par votre téléphone. L’application n’envoie aucune donnée à CoinGecko.

## Autorisations Android

- Internet et état du réseau : pour joindre le serveur du jeu.
- Vibration : retour haptique.
- Réglages audio : sons et musique du jeu.
- L’accéléromètre sert uniquement à l’effet de parallaxe de l’écran d’accueil ; ses valeurs ne sont ni enregistrées ni envoyées.

## Partage

Le bouton de partage ouvre la fenêtre de partage d’Android avec un texte de score. Rien n’est envoyé tant que vous ne choisissez pas vous-même une application de destination.

## Suppression de vos données

- Données locales : effacez les données de l’application ou désinstallez-la.
- Classement : pour demander la suppression d’un score associé à votre adresse de wallet, écrivez à l’adresse de contact ci-dessus en indiquant cette adresse. Les entrées du classement sont de toute façon supprimées automatiquement au bout de 30 jours.

## Mineurs

L’application ne collecte pas volontairement de données auprès de mineurs. La connexion du wallet est facultative.

## Modifications

Cette politique peut être mise à jour ; la date en haut de page indique la dernière version.

---

# Privacy Policy — RETRO Defense (English)

Last updated: December 14, 2026.

Publisher: Ry (independent developer). Contact: **[contact email to be filled in by Ry]**.

RETRO Defense does not ask for your name, email or an account. There are no ads, no analytics and no tracking. The only data linked to a person is the **public address of your Solana wallet**, and only if you choose to submit your score to the leaderboard.

**Stored on your device.** The app stores locally your best scores and your settings (graphics quality, sound, music, haptics). This data never leaves the device and is deleted when you clear the app data or uninstall the app.

**Wallet connection (optional).** If you connect a Solana wallet through Mobile Wallet Adapter, the app receives the wallet’s public address. It never receives your private key or recovery phrase, and never asks for a transaction or payment. To submit a score, the app asks your wallet to **sign a message** containing the date, the score, the wallet address and a nonce. This is an off-chain signature and moves no funds.

**Sent to the game server.** The app contacts the game server (hosted on Vercel) to fetch the daily level and the leaderboard, and to submit a signed score if you choose to. For a score submission, the server receives the signed message, the signature and the wallet’s public key. It keeps the best daily score linked to the wallet address for 30 days, and a per-wallet daily submission counter and the anti-replay nonce for 2 days. The leaderboard is public and shows rank, score and a shortened wallet address. Leaderboard storage uses Upstash Redis. As with any web service, the host (Vercel) processes request IP addresses for routing and abuse prevention (rate limiting). Server logs only record the first 4 characters of a wallet address, never the signature. The daily level is built from CoinGecko market data fetched by the server; the app sends no data to CoinGecko.

**Android permissions.** Internet and network state (to reach the game server), vibration (haptics), audio settings (game sound and music). The accelerometer is only used for the home screen parallax effect; its values are neither stored nor sent.

**Sharing.** The share button opens the Android share sheet with a score text; nothing is sent unless you pick a destination app yourself.

**Deleting your data.** Local data: clear the app data or uninstall. Leaderboard: to request deletion of a score linked to your wallet address, write to the contact address above and include that address. Leaderboard entries are automatically deleted after 30 days anyway.

**Children.** The app does not knowingly collect data from children. Wallet connection is optional.

Jeu basé sur des données de marché. Pas un conseil d'achat ou de vente. · Data by CoinGecko
