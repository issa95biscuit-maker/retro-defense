# LIVRAISON — checklist pour Ry (dans l'ordre)

Clôture : mercredi 16/12/2026 à 00:59 (heure de Paris). Fais les étapes dans l'ordre ; chaque étape indique ce qui est déjà vérifié.

## (a) Relire et merger la PR #1 (dev → main)

1. Ouvre https://github.com/issa95biscuit-maker/retro-defense/pull/1 et relis le résumé.
2. Vérifie que les contrôles sont verts, puis **Merge pull request** (merge simple, pas de force-push, pas de push direct sur main).

## (b) Vérifier Vercel (projet `retro-defense-proxy`)

- **Branche de production : `main`** — vérifié le 14/12/2026 via l'API Vercel (`link.productionBranch = "main"`, dépôt `issa95biscuit-maker/retro-defense`, dossier racine `proxy`). Rien à changer.
- Aujourd'hui `https://retro-defense-proxy.vercel.app/api/daily-level` répond **500**, ce qui est normal : `main` ne contient encore que le README initial, donc la production n'a pas de code proxy.
- **Après le merge** (a), attends que le déploiement de production soit READY (onglet Deployments), puis vérifie :
  ```bash
  curl -s https://retro-defense-proxy.vercel.app/api/daily-level | head -c 400
  ```
  Attendu : un JSON avec `"available": true`, la date du jour (UTC), les vagues et `"attribution": {"text": "Data by CoinGecko", ...}`.

## (c) Variables Vercel (à poser toi-même, en « Sensitive »)

Projet `retro-defense-proxy` → Settings → Environment Variables. Coche **Production** et **Preview** :

| Variable                     | Où l'obtenir                                                                              |
| ---------------------------- | ----------------------------------------------------------------------------------------- |
| `COINGECKO_API_KEY`          | ton compte CoinGecko (clé API Pro / Demo)                                                 |
| `UPSTASH_REDIS_REST_URL`     | Upstash (https://console.upstash.com) : crée une base Redis gratuite, onglet **REST API** |
| `UPSTASH_REDIS_REST_TOKEN`   | même page Upstash, **REST API**                                                           |
| `ALLOWED_ORIGIN` (optionnel) | laisser vide pour l'appli native                                                          |

État au 14/12/2026 : **aucune variable n'est posée** sur le projet. Sans elles, le proxy fonctionne quand même pour le niveau du jour (API CoinGecko publique sans clé, cache en mémoire), mais **le classement et l'envoi de score ne marchent pas** : `GET /api/leaderboard` renvoie `available: false` et `POST /api/score` renvoie 503. Pose donc les trois variables avant la soumission, puis redéploie (Deployments → ⋯ → Redeploy).

## (d) Construire l'APK avec l'URL de production

```bash
git checkout dev && git pull --rebase origin dev   # ou main après le merge
npm install
echo 'EXPO_PUBLIC_PROXY_URL=https://retro-defense-proxy.vercel.app' > .env
npx expo export --platform android   # vérification rapide
eas build -p android --profile preview --local
```

- Le profil `preview` (`eas.json`) produit un **APK** installable.
- Signature : laisse EAS gérer les identifiants (il demande ou génère le keystore) ou utilise le tien. Garde le keystore hors du dépôt (`*.keystore`, `*.jks` sont ignorés par git).
- L'APK de test fourni (`retro-defense-test.apk`) est signé avec la clé de **debug** Android et pointe sur l'aperçu de `dev` : utile pour tester, pas pour publier.
- Vérifie ensuite que « Jouer au niveau du jour » affiche le vrai niveau.

## (e) Captures d'écran du téléphone

Sur le Seeker, en paysage, prends :

1. Accueil (niveau du jour + mention légale + « Data by CoinGecko »)
2. Jeu en pleine vague (robots, aliens, faisceaux)
3. Cockpit
4. Résultats (détail du score, bouton « Signer et envoyer mon score »)
5. Classement

Dépose-les dans `docs/images/` (noms : `home.png`, `game.png`, `cockpit.png`, `results.png`, `leaderboard.png`) et remplace les images « rendu hors appareil » dans la section Captures du README. Suis aussi `TESTING.md`.

## (f) Soumission — CoinGecko Long Tail, catégorie Seeker

- [ ] Dépôt public : https://github.com/issa95biscuit-maker/retro-defense (README complet)
- [ ] APK release signé par toi, testé sur le Seeker
- [ ] Vidéo de démo ≤ 3 min (script : `docs/VIDEO_SCRIPT.md`)
- [ ] « Data by CoinGecko » visible sur les captures, dans la vidéo et le README
- [ ] Mention « Jeu basé sur des données de marché. Pas un conseil d'achat ou de vente. » visible
- [ ] Captures d'écran du téléphone dans la soumission
- [ ] Catégorie : **Seeker**

## Annexe — contrôle rapide du proxy (ajouté le 14/12/2026)
- `curl -s https://retro-defense-proxy.vercel.app/api/health` doit répondre `{"ok":true,...}` avec la version, la source CoinGecko (`public` tant qu'aucune clé n'est posée) et `"redis":false/true`. Après avoir posé les variables Upstash et redéployé, `redis` doit passer à `true` : c'est le signe que le classement et l'envoi de score sont actifs.
- Les erreurs du proxy ont toutes la forme `{"ok":false,"error":"code"}`.

## Identité visuelle et « game feel » (passe design)

- **Thème** (`src/theme.ts`) : palette néon sur violet nuit, police pixel *Press Start 2P* embarquée (licence OFL : `assets/fonts/OFL-PressStart2P.txt`, fonctionne hors ligne), échelle d'espacement `space`, fond étoilé + lignes de balayage CRT sur les écrans hors jeu (aucune ligne dans le jeu : 60 fps).
- **Accueil** : logo, scène d'illustration dessinée avec les vraies formes du jeu, carte « Niveau du jour » (tendance SOL, nombre de vagues, boss oui/non, une puce par vague avec le token et son % ; « n/d » si la donnée manque), gros bouton JOUER qui pulse.
- **En jeu** (Skia, `src/render/fx.ts` + `drawGame.ts`) : éclair blanc quand une cible encaisse, particules + anneau + « +10 » à chaque élimination, série **COMBO ×N** (affichage seulement, le score ne change pas), secousse d'écran légère (robot perdu, apparition et mort du boss, défaite), bannière de vague animée « VAGUE n/N · TOKEN −x,xx % », apparition en rebond des robots, robots qui respirent / reculent quand ils tirent (éclair de bouche), générateur qui pulse, un visuel par alien (Rapide : traînée de vitesse ; Tank : démarche lourde et contour épais ; Volant : ailes qui battent + ombre au sol ; Boss : aura et feux chenillard), cases libres éclairées quand un robot est choisi (vert = posable, rouge = énergie ou recharge insuffisante), bouton Cockpit qui pulse quand il est disponible.
- **Réglages des effets** : tous dans `sizes.game.fx` (`src/theme.ts`). Pools de taille fixe, aucune allocation par frame, tests dans `src/render/fx.test.ts`.
- **Résultats / Classement** : score qui « tombe » avec compteur animé, record personnel local (★ NOUVEAU RECORD ★), podium or / argent / bronze, ligne « vous » encadrée, états chargement / hors ligne / vide avec bouton Réessayer, libellés d'accessibilité et retours haptiques (réglables).


## Passe « studio » : 3D, cinématiques et son

- **Plateau 3D** : caméra basse (fond du plateau à 78 %), horizon synthwave (soleil rayé, montagnes en parallaxe, sol néon qui défile), entités en volume triées par profondeur avec brouillard, ombres de contact, halo laser flouté, débris qui retombent et rebondissent, ondes de choc à plat sur le sol. Le toucher inverse exactement la projection et la caméra (`src/render/projection.ts`, `camera.ts`, tests).
- **Boss** : soucoupe 3D (coque pleine + fil de fer qui tourne, sommets projetés à chaque image), sur le plateau et dans le Cockpit ; dolly caméra à son arrivée.
- **Cinématiques** : push-in à chaque vague, recul et bascule à la victoire, glitch puis extinction cathodique à la défaite, logo 3D extrudé qui se révèle à l'accueil (Reanimated), parallaxe gyroscopique (qualité Haute).
- **Son** : effets chiptune et boucle musicale de 36 s générés par `node scripts/audio/synth.js` (assets/audio, WAV), lus par expo-audio avec des lecteurs en pool ; réglages Son et Musique.
- **Réglages** : Qualité graphique Haute / Basse (Basse coupe brouillard, halos, horizon animé, reflets ; volumes sur 1 couche ; moins de débris).
- Direction artistique et budget de performance : `docs/DIRECTION_ARTISTIQUE.md`.
