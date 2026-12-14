# RETRO Defense — kit de publication Solana dApp Store

Checklist pas à pas pour Ry. Préparé le 14/12/2026 à partir de la documentation officielle (pages modifiées le 26/10/2026).
Paquet : `fr.retro.defense` · version 1.0.0 · versionCode 1 · arm64-v8a.

## 0. Ce qui est prêt dans le dépôt

| Fichier                                       | Contenu                                              |
| --------------------------------------------- | ---------------------------------------------------- |
| `docs/store/icon-512.png`                     | Icône 512×512, fond plein sans transparence          |
| `docs/store/banner-1200x600.png`              | Bannière 1200×600                                    |
| `docs/store/screenshot-01…06-*-1920x1080.png` | 6 captures 1920×1080 (16:9), même taille pour toutes |
| `docs/store/LISTING.md`                       | Textes de la fiche en français et en anglais         |
| `docs/PRIVACY.md`                             | Politique de confidentialité (FR + EN)               |
| `docs/TERMS.md`                               | Conditions d’utilisation (FR + EN)                   |
| `eas.json`                                    | Nouveau profil `dapp-store` (APK release)            |

Les captures sont des **rendus hors appareil**, faits avec le code de dessin du jeu ; chaque rendu porte la mention « Rendu hors appareil … captures téléphone à venir ». Aucun cadre de téléphone n’est simulé. Si tu as de vraies captures du Seeker, elles sont préférables pour la fiche et pour le hackathon.

Aucune « feature graphic » n’est demandée par la documentation actuelle (seulement icône, bannière et 4 à 8 aperçus) : rien n’a été généré pour ça.

## 1. Exigences officielles vérifiées (avec sources)

### APK

- APK signé avec ta clé de release ; **les builds debug sont refusés** ; l’APK doit supporter `arm64-v8a` et faire au plus 2 Go. — https://docs.solanamobile.com/dapp-store/submit-new-app
- « Ensure you are submitting a release build of your app that is signed. Debug builds will not be accepted. » — https://docs.solanamobile.com/dapp-store/checklist
- Le dApp Store accepte des **APK**, pas des AAB (EAS produit un AAB par défaut). Pour Expo, la doc propose un profil `dapp-store` avec `"buildType": "apk"`. Vérification : `apksigner verify --print-certs app-release.apk`. — https://docs.solanamobile.com/dapp-store/build-and-sign-an-apk
- Si l’appli est aussi publiée sur Google Play, il faut une **clé de signature distincte** pour le dApp Store. — même page.
- Chaque mise à jour doit être signée avec la **même clé**, garder le même nom de paquet, et avoir un `versionCode` et un `versionName` incrémentés. — https://docs.solanamobile.com/dapp-store/submit-an-update
- `debuggable` doit être faux et le certificat ne doit pas être celui d’Android Debug : c’est ce que contrôle l’outil officiel `solana-mobile release check --apk` (notes de version v0.6.0) — https://github.com/solana-mobile/solana-mobile-cli/releases/tag/v0.6.0. Un prebuild Expo standard signe la variante release avec la clé **debug** : un APK peut donc être « signé » mais avec la mauvaise clé (guide Solana Mobile) — https://github.com/solana-mobile/solana-mobile-skills/blob/main/skills/solana-mobile-publishing/SKILL.md
- `targetSdk` minimum : **aucune exigence trouvée** dans la doc (à vérifier). L’APK v5 a targetSdk 36.

### Visuels et textes

Source : https://docs.solanamobile.com/dapp-store/listing-page-guidelines

- Icône : 512×512, avec une couleur de fond (pas de transparence).
- Bannière : 1200×600.
- Aperçus : 4 à 8 captures ou vidéos ; JPG, PNG, GIF ou WebP, 3 Mo maximum chacun ; portrait (9:16) ou paysage (16:9) pour le premier, et **tous les autres aux mêmes dimensions** ; au moins 1080 px en largeur et en hauteur recommandé.
- Vidéo (facultative) : `.mp4`, 30 Mo maximum chacun ; 1920×1080 fortement recommandé.
- Nom : 25 caractères maximum. Description courte : 50 caractères maximum. Description longue et « What’s New » : pas de limite publiée (à vérifier dans le portail).

### Compte, wallet, coût, stockage

Source : https://docs.solanamobile.com/dapp-store/submit-new-app

- Il faut un site public sur l’appli, ta société ou toi comme développeur, plus des **conditions d’utilisation et une politique de confidentialité, chacune sur sa propre page HTTPS publique**.
- Wallet Solana en extension navigateur (Solflare, Phantom…) avec « a small amount of SOL ». La doc recommande un **nouveau wallet réservé à la publication de cette appli**. Ce wallet éditeur est nécessaire pour **toutes** les soumissions futures : ne pas en perdre l’accès.
- Montant exact de SOL : **non publié** dans la doc officielle (à vérifier : lis le montant affiché par le portail). Des guides tiers parlent d’environ 0,2 SOL (https://learn.blueshift.gg/en/courses/dapp-store-publishing/solana-dapp-store) ; ce n’est pas une source officielle.
- Stockage : « Uploads use Cloudflare R2 by default. To use ArDrive or AWS S3 instead, change the storage provider in Settings > Preferences. » Arweave n’est donc plus le stockage par défaut.
- Vérification d’identité KYC (particulier) ou KYB (société) : on peut la passer à la création du profil, mais **impossible d’ajouter une dApp avant d’être approuvé**.
- Le Package Name doit correspondre exactement à l’application ID, ne doit pas être déjà pris et ne peut plus changer ensuite.
- Enregistrer la fiche puis approuver la transaction **minte l’App NFT**.

### Revue

Source : https://docs.solanamobile.com/dapp-store/submit-new-app

- Après soumission, la version passe « In Review ». Résultat envoyé par e-mail depuis `publishersupport@dappstore.solanamobile.com`, **en général sous 3-4 jours ouvrés** pour une première soumission ; ordre d’arrivée. Sans réponse après 5 jours ouvrés : ticket « App Review Inquiry » sur le Discord (#dev-answers).
- Mises à jour : en général 1-2 jours ouvrés — https://docs.solanamobile.com/dapp-store/submit-an-update
- Refus fréquents : site éditeur inaccessible ou sans rapport, liens CGU / confidentialité cassés ou non publics.

### Règles utiles pour un jeu qui utilise des données de marché

Source : https://legal.solanamobile.com/publisher-policy (mise à jour 21/07/2026)

- Pas de contenu trompeur : pas de fausse affiliation, pas de confusion avec une autre marque. La fiche indique donc « Data by CoinGecko » comme attribution, sans laisser croire à un partenariat.
- Données utilisateur : politique de confidentialité obligatoire, transparence, moyen de suppression des données.
- Services financiers réglementés : documents exigés seulement si l’appli fournit de tels services. RETRO Defense n’en fournit pas : on joue pour des points, sans mise ni gain.
- Pas de WebView chargeant du contenu non fiable : l’appli est native, sans WebView.
- Propriété intellectuelle : ne pas reprendre d’éléments d’un autre jeu.
- La politique ne contient pas de règle spécifique aux jeux utilisant des données de marché ni de section « jeux d’argent » explicite (à vérifier auprès du support si besoin).

## 2. Points bloquants côté appli (état au 14/12/2026)

| #   | Point                                                                                                                                                                          | État / action                                                                                                                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **APK de test v5 signé avec la clé debug** (`CN=Android Debug`, vérifié avec `apksigner`)                                                                                      | Bloquant pour le store. Il faut l’APK release signé avec ta clé (étape 4).                                                                                                                                                                     |
| 2   | **Icône de l’appli** : c’était encore le logo par défaut d’Expo (icône, icône adaptative, splash)                                                                              | **Corrigé** : icône, icône adaptative et splash reprennent le visuel RETRO Defense de `docs/store/icon-512.png`. Visible seulement dans un nouvel APK.                                                                                         |
| 3   | Permission `ACTIVITY_RECOGNITION` (ajoutée par expo-sensors, inutile : seul l’accéléromètre sert à la parallaxe)                                                               | **Corrigé** : retirée via `android.blockedPermissions`. Vérifié dans le manifeste généré par `expo prebuild`.                                                                                                                                  |
| 4   | `FOREGROUND_SERVICE` + `FOREGROUND_SERVICE_MEDIA_PLAYBACK` (ajoutées par expo-audio, lecture en arrière-plan activée par défaut alors que le jeu ne joue rien en arrière-plan) | **Corrigé** : `enableBackgroundPlayback: false` dans le plugin expo-audio. Vérifié : absentes du manifeste généré.                                                                                                                             |
| 5   | `versionCode`                                                                                                                                                                  | Absent de `app.json` (Expo mettait 1 par défaut). **Ajouté** explicitement : `android.versionCode: 1`. À incrémenter (2, 3…) à chaque mise à jour.                                                                                             |
| 6   | `eas.json` : `production` produit un **AAB** (refusé), `preview` produit un APK mais en distribution interne                                                                   | **Ajouté** le profil `dapp-store` (APK, variante release `assembleRelease`).                                                                                                                                                                   |
| 7   | **Politique de confidentialité et CGU** : pages HTTPS publiques exigées                                                                                                        | Textes prêts (`docs/PRIVACY.md`, `docs/TERMS.md`). **À publier** (étape 3) et à compléter avec ton e-mail de contact.                                                                                                                          |
| 8   | **Site web** de l’appli                                                                                                                                                        | Le dépôt public https://github.com/issa95biscuit-maker/retro-defense peut servir ; acceptation par le portail à vérifier.                                                                                                                      |
| 9   | URL du serveur dans l’APK (`EXPO_PUBLIC_PROXY_URL`)                                                                                                                            | Doit pointer sur la production `https://retro-defense-proxy.vercel.app` (fichier `.env`, jamais commité). L’APK de test v5 pointe sur l’aperçu de `dev`.                                                                                       |
| 10  | Production du proxy                                                                                                                                                            | Aujourd’hui `main` ne contient que le README : merger la PR #1 et poser `COINGECKO_API_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (voir `docs/LIVRAISON.md`). Sans Upstash, le classement et l’envoi de score ne marchent pas. |
| 11  | Captures réelles du téléphone                                                                                                                                                  | Facultatif mais recommandé (hackathon).                                                                                                                                                                                                        |

Permissions restantes après correction (manifeste généré) : INTERNET, MODIFY_AUDIO_SETTINGS, VIBRATE, READ/WRITE_EXTERNAL_STORAGE (Android ≤ 12 seulement), plus ACCESS_NETWORK_STATE et WAKE_LOCK ajoutées par les bibliothèques.

Données personnelles (vérifié dans le code) : stockage local seulement pour les records (`src/best.ts`) et les réglages (`src/settings.ts`) ; connexion wallet facultative ; l’envoi de score est une **signature de message** (`components/score-submit.tsx`, `signMessages`), sans transaction. Le serveur garde l’adresse du wallet avec le meilleur score du jour 30 jours, le compteur d’envois et le nonce 2 jours (`proxy/lib/balance.ts`). Aucun outil d’analyse ni de publicité dans `package.json`.

## 3. Publier les pages légales (HTTPS public)

Choisis une option, puis vérifie que chaque URL s’ouvre sans connexion :

1. **GitHub Pages** sur le dépôt public (Settings → Pages, source `dev` ou `main`, dossier `/docs`), ou
2. une page statique ajoutée au proxy Vercel, ou
3. tout hébergeur de pages statiques.

Une simple page GitHub « blob » peut suffire si elle est publique, mais une page rendue (Pages) est plus propre (à vérifier : le portail contrôle que le lien est joignable).

Avant publication : remplace **[adresse e-mail de contact à compléter par Ry]** dans `docs/PRIVACY.md` et `docs/TERMS.md`.

## 4. Construire l’APK release signé avec ta clé

À faire par toi : la clé de signature reste chez toi. Ne la mets jamais dans le dépôt ni dans un message.

```bash
git checkout dev && git pull --rebase origin dev
npm ci --include=dev
echo 'EXPO_PUBLIC_PROXY_URL=https://retro-defense-proxy.vercel.app' > .env
eas build -p android --profile dapp-store --local
```

- Le profil `dapp-store` produit un **APK** de la variante **release** (pas de dev client, contrairement à `development`).
- `preview` produit aussi un APK, mais il est prévu pour la distribution interne ; `production` produit un AAB, **inutilisable** pour le dApp Store.
- Signature : quand EAS demande les identifiants, fournis **ton** keystore de release (ou laisse EAS en gérer un pour ce projet, puis garde-le). Ne réutilise pas la clé debug.
- Alternative sans EAS : `npx expo prebuild -p android` (sans `--clean` si `android/` existe déjà), configurer ta signature release, puis `cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a`.

Vérifications avant l’envoi :

```bash
apksigner verify --print-certs <ton-apk>.apk     # le DN ne doit PAS être « CN=Android Debug »
aapt dump badging <ton-apk>.apk | grep -E "package:|debuggable|native-code|uses-permission"
```

Attendu : `package: name='fr.retro.defense' versionCode='1'`, aucune ligne `application-debuggable`, `native-code: 'arm64-v8a'`, et ni `ACTIVITY_RECOGNITION` ni `FOREGROUND_SERVICE_MEDIA_PLAYBACK`.

Puis installe cet APK sur ton Seeker et teste : niveau du jour réel, partie complète, Cockpit, signature du score, classement, son et musique.

## 5. Portail éditeur (https://publish.solanamobile.com)

1. Crée ton compte éditeur (e-mail, nom, mot de passe, code reçu par e-mail).
2. Crée ton profil : particulier, ton nom, ton site.
3. Fais la vérification KYC et attends l’approbation.
4. Connecte ton wallet éditeur (extension navigateur) avec un peu de SOL. Garde-le précieusement.
5. Ajoute la dApp et remplis la fiche avec `docs/store/LISTING.md` :
   - Package Name : `fr.retro.defense`
   - Nom, description courte, description longue
   - Icône `docs/store/icon-512.png`, bannière `docs/store/banner-1200x600.png`
   - Captures `docs/store/screenshot-01…` (au moins 4 ; toutes en 1920×1080)
   - Site, e-mails de support et de contact, URL des CGU et de la politique de confidentialité
6. **Save** puis approuve la transaction dans ton wallet (mint de l’App NFT).
7. **Releases → New Version** : envoie l’APK release signé, remplis « What’s New » (`LISTING.md`), **Submit**, et approuve **chaque** demande de signature sans en sauter.
8. La version passe « In Review » ; réponse par e-mail en général sous 3-4 jours ouvrés.

## 6. Ce que toi seul peux faire

1. Construire et signer l’APK release avec ta clé, puis le tester sur le Seeker.
2. Merger la PR #1 et poser les variables Vercel.
3. Publier les pages confidentialité / CGU (avec ton e-mail) et choisir le site et les e-mails de la fiche.
4. Créer le compte éditeur, faire le KYC, connecter et financer le wallet éditeur.
5. Signer les transactions du portail et soumettre.
