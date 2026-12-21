# RETRO Defense

**Tower defense « robots contre aliens » pour Android (Solana Seeker), dont le niveau change chaque jour avec le marché.**

Chaque jour (UTC), un **niveau du jour** unique est généré à partir des vraies données CoinGecko de l'écosystème Solana :
les plus fortes **baisses** deviennent des **vagues d'aliens**, les plus fortes **hausses** renforcent les **robots**,
et un krach de 20 % ou plus fait apparaître le boss **Rug Mothership**. Le même niveau pour tout le monde, un classement du jour,
un score **signé avec le wallet** (Mobile Wallet Adapter), et un **mode Cockpit** en vue à la 1re personne.

> **Jeu basé sur des données de marché. Pas un conseil d'achat ou de vente.**
> On joue pour des points : aucune mise, aucun achat, aucune récompense en crypto, aucune transaction.

**Data by [CoinGecko](https://www.coingecko.com)**

- Hackathon : **CoinGecko — Long Tail**, catégorie **Seeker** (appli Android native pour le Solana Seeker / Solana Mobile).
- Appli native Expo / React Native (pas de WebView, pas de PWA), créée depuis le modèle officiel Solana Mobile `expo-web3js-minimal`.
- Graphismes originaux dessinés avec Skia (formes néon), aucun élément tiré d'un autre jeu.

## Captures

> **Rendu hors appareil** : ces images sont produites sans téléphone par `npm run render:docs` (moteur de jeu et fonctions de dessin **réels** de l'appli, exécutés sur CanvasKit/Skia dans Node, thème `src/theme.ts`). Les vraies captures du Seeker remplaceront ces images (dossier `docs/images/`).

| Jeu (niveau du jour réel, 14/12/2026)       | Jour de krach avec boss Rug Mothership (données de test) |
| ------------------------------------------- | -------------------------------------------------------- |
| ![Jeu](docs/images/game-niveau-du-jour.png) | ![Boss](docs/images/game-boss-krach.png)                 |

| Cockpit (1re personne, 15 s)        | Cockpit : boss Rug Mothership                 |
| ----------------------------------- | --------------------------------------------- |
| ![Cockpit](docs/images/cockpit.png) | ![Cockpit boss](docs/images/cockpit-boss.png) |

_À ajouter depuis le téléphone : accueil, résultats (score signé), classement._

## Comment se joue une partie

- Grille de **5 couloirs × 9 cases** en paysage. Les aliens arrivent par la droite ; s'ils atteignent la gauche, c'est perdu.
- Énergie : 50 au départ, +25 toutes les 8 s. Robots :
  - **Générateur** (50 ⚡, 100 PV) : +25 ⚡ toutes les 6 s.
  - **Laser** (100 ⚡, 120 PV) : 20 dégâts/s sur l'alien le plus proche de son couloir.
  - **Bouclier** (75 ⚡, 600 PV) : bloque les aliens.
  - Recharge de 5 s par type, recyclage (appui long) remboursé à 50 %.
- Aliens : **Rapide** (100 PV, vitesse 1,6), **Tank** (300 PV, 0,7), **Volant** (120 PV, 1,2, passe au-dessus du 1er Bouclier), boss **Rug Mothership**.
- **Cockpit** (une fois par partie, à partir de la vague 2 ou à l'arrivée du boss) : 15 s en vue 1re personne, on touche les aliens
  qui grossissent à l'approche (+30 par alien, -10 ⚡ si un alien passe ; le Mothership encaisse 6 tirs, +150).
- **Score** = éliminés × 10 + énergie restante + 500 en cas de victoire + points Cockpit.
- Pause, vitesse ×2, vibrations (désactivables dans Réglages).

## Comment le niveau du jour est généré

Le proxy (`proxy/lib/level.ts`, fonction pure `generateLevel`, testée) lit deux appels CoinGecko :
`/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=100&price_change_percentage=24h`
et `/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true`. Tous les réglages sont dans `proxy/lib/balance.ts` :

| Règle               | Valeur (balance.ts)                                                                                                                                        |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tokens retenus      | variation 24 h connue et volume 24 h ≥ 500 000 $ (`MIN_VOLUME`)                                                                                            |
| Vagues d'aliens     | les **6** plus fortes baisses (`ALIEN_WAVES`), la pire en premier                                                                                          |
| Type d'alien        | **Tank** si le token est dans le top 30 de la catégorie (`TANK_TOP_RANK`), sinon **Volant** si la baisse dépasse 15 % (`FLYER_DROP_PCT`), sinon **Rapide** |
| PV d'un alien       | PV de base × min(1 + \|variation\| / 20, 2) (`HP_CHANGE_DIVISOR`, `HP_MULT_CAP`)                                                                           |
| Aliens par vague    | min(4 + arrondi(volume / 5 M$), 10) (`BASE_COUNT`, `VOLUME_PER_ALIEN`, `MAX_COUNT`)                                                                        |
| Bonus robots        | les 3 plus fortes hausses (hors aliens) → Générateur, Laser, Bouclier ; bonus = min(variation, 50) %                                                       |
| Marché baissier     | si le SOL baisse sur 24 h : +1 vague, intervalle 25 s × 0,9                                                                                                |
| Boss Rug Mothership | si la pire baisse est ≤ -20 % (`BOSS_DROP_PCT`), PV = 40 × 100                                                                                             |
| Donnée absente      | reste `null` et s'affiche **« n/d »**, jamais 0                                                                                                            |

Le niveau est mis en cache dans Redis (`rd:level:AAAA-MM-JJ`, écriture unique) : tout le monde joue le même niveau ce jour-là.
Si CoinGecko ne répond pas, le proxy sert le dernier niveau (marqué « données d'hier ») ; sinon l'appli propose l'**Entraînement** (niveau fixe, non classé).

## Architecture

```
Appli Android (Expo SDK 58, React Native, Skia)          Proxy Vercel « retro-defense-proxy »
┌───────────────────────────────────────────┐           ┌─────────────────────────────────────┐
│ app/          écrans expo-router           │  HTTPS    │ api/daily-level   niveau du jour      │
│   index · game · results · leaderboard ·   │ ───────►  │ api/markets       marchés (60 s)     │
│   settings                                 │           │ api/leaderboard   top 50 du jour      │
│ src/game/     moteur pur (pas fixe 60 Hz), │           │ api/score         score signé         │
│               cockpit, helpers (Jest)      │           │ lib/level.ts + balance.ts (pur)       │
│ src/render/   rendu Skia impératif         │           │ lib/score/ (tweetnacl + bs58)         │
│ src/api/      proxy, message signé, envoi  │           │ Upstash Redis (cache, nonces, zset)   │
│ MWA           signIn / signMessages        │           └──────────────┬──────────────────────┘
└───────────────────────────────────────────┘                          │ clé API côté serveur
                                                                        ▼
                                                              CoinGecko Pro API
```

- `src/game/` : moteur de grille en TypeScript pur (état JSON sérialisable, pas fixe 60 ticks/s), logique du Cockpit (pool d'objets fixe), adaptation du niveau du jour, helpers d'interface. Couvert par Jest.
- `src/render/` : chaque frame est dessinée dans une `SkPicture` (formes et peintures pré-créées, aucune allocation d'élément React par frame).
- `src/theme.ts` : toutes les couleurs et tailles. `proxy/lib/balance.ts` : tous les réglages de génération et de score.
- `src/api/scoreMessage.ts` est une copie identique de `proxy/lib/score/message.ts` (un test le vérifie).

### Score signé

1. L'appli construit exactement `RETRO Defense | date:AAAA-MM-JJ | score:N | wallet:ADRESSE | nonce:UUID` (date du jour UTC, nonce UUID v4).
2. Le wallet le signe via MWA `signMessages` (**aucune transaction**). La signature est vérifiée localement puis encodée en base58.
3. `POST /api/score` avec `{ message, signature, publicKey }`. Le proxy vérifie la signature ed25519, la date, le nonce unique,
   la plausibilité du score (bornée par le niveau du jour), le quota (10 envois par jour et par wallet) et garde le meilleur score par wallet.
   Réponses affichées en français : 200 (record ou non), 400, 401, 409, 413, 422, 429, 503, réseau indisponible (n/d).

## API du proxy

- `GET /api/daily-level` — niveau du jour (cache Redis `rd:level:AAAA-MM-JJ`, repli `stale: true`, sinon `{ available: false }`).
- `GET /api/health` — état du proxy (version, source CoinGecko, Redis oui/non), sans secret.
- `GET /api/markets` — liste allégée des marchés (cache 60 s).
- `GET /api/leaderboard?date=AAAA-MM-JJ` — top 50 du jour (sans stockage Redis configuré : `{ available: false, top: [] }`).
- `POST /api/score` — voir « Score signé ». Limite de 30 requêtes/min par IP sur toutes les routes.

## Lancer et tester

```bash
# Appli
cp .env.example .env              # EXPO_PUBLIC_PROXY_URL
npm install
npm test                          # Jest : 10 suites, 134 tests (moteur, cockpit, équilibrage, helpers, message signé, envoi du score)
npx tsc --noEmit && npm run lint:check
npm run render:docs              # régénère les images de docs/images (rendu hors appareil)
npm run android                   # build de dev sur appareil / émulateur (Fake Wallet ou Seed Vault)
npm run web                       # démo navigateur sans wallet (téléphone ou ordinateur)
npm run simulate                  # simulation d’équilibrage (joueur scripté / sans défense)

# APK de test (profil "preview" d'eas.json → APK installable)
eas build -p android --profile preview --local

# Proxy
cd proxy && npm install && npm test   # Jest : 9 suites, 73 tests
npm run level:sample              # affiche un niveau d'exemple (données de test)
```

Checklist de test sur téléphone : [`TESTING.md`](TESTING.md). Script de la vidéo de démo : [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md). **Livraison (checklist pour Ry) : [`docs/LIVRAISON.md`](docs/LIVRAISON.md).**

## Variables d'environnement (noms seulement)

| Où                                  | Variable                                             | Rôle                                                              |
| ----------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------- |
| Appli (`.env`, compilée dans l'APK) | `EXPO_PUBLIC_PROXY_URL`                              | URL publique du proxy. **Seule variable de l'appli, aucune clé.** |
| Proxy (Vercel, « Sensitive »)       | `COINGECKO_API_KEY`                                  | clé CoinGecko Pro (jamais côté appli)                             |
| Proxy                               | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | cache, nonces, classement                                         |
| Proxy (optionnel)                   | `ALLOWED_ORIGIN`                                     | origine web autorisée en CORS (vide pour l'appli native)          |

## Sécurité

- **Aucun secret dans le dépôt, l'APK ou les logs.** La clé CoinGecko et les jetons Upstash ne vivent que dans Vercel ; l'appli ne connaît que l'URL du proxy.
  La compilation vérifie qu'aucune chaîne `api-key`, `x-cg` ou `UPSTASH` n'apparaît dans le bundle.
- `.gitignore` exclut `.env*`, `*.keystore`, `*.jks`, `credentials.json`, etc. L'APK de publication est signé par le porteur du projet, hors du dépôt.
- Wallet : connexion Sign-In With Solana (une seule demande, aucune transaction) ; le score est une **signature de message**, jamais une transaction.
- Proxy : limite de débit par IP (Upstash Ratelimit), erreurs génériques sans détail interne, taille de corps limitée, nonce à usage unique,
  date du jour imposée, score borné par le niveau du jour, quota quotidien par wallet. Pas d'en-tête CORS par défaut.
- Données : une valeur manquante reste « n/d », jamais 0. Mention « Data by CoinGecko » sur chaque écran.

## Équilibrage

`src/game/simulate.ts` joue le niveau sans interface avec un joueur scripté ou sans défense (`npm run simulate`). `src/game/balance.test.ts` vérifie que le niveau réel du 14/12/2026 et l’Entraînement sont gagnables par un joueur correct mais perdus sans défense, et qu’un jour de krach synthétique (pire baisse -25 %, boss) reste gagnable. Pour garder les jours de krach jouables, `HP_MULT_CAP` est passé de 3 à 2 et `MAX_COUNT` de 12 à 10.

### Robustesse du proxy (back-end)
- **Nouveau : `GET /api/health`** — version, commit court, source CoinGecko (`pro`/`public`), Redis oui/non, environnement et région Vercel. Aucun secret.
- **CoinGecko** : jusqu'à 2 nouvelles tentatives (attente 400 ms puis 1,2 s, `Retry-After` court respecté) sur 429, 5xx et erreurs réseau, délai de 4 s par tentative et budget total de 8 s. Si CoinGecko échoue : dernier niveau connu avec `stale:true`, sinon `{available:false}`. Un niveau sans aucune vague n'est jamais figé ni mis en cache. Les valeurs absentes restent `null` (« n/d »), jamais 0.
- **`POST /api/score`** : limite stricte de 8 requêtes/min/IP, corps limité à 2 Ko (413), type de contenu JSON ou texte (415), date du message = jour UTC (la veille reste acceptée 10 min après minuit UTC), score borné par le niveau du jour. Réglages dans `proxy/lib/balance.ts`.
- **Limites de débit** : Redis si configuré, sinon limiteur mémoire souple par instance (aussi en repli si Redis est en erreur). Réponse 429 avec `Retry-After`.
- **Erreurs JSON cohérentes** : `{ "ok": false, "error": "code" }`. En-têtes de sécurité sur toutes les réponses. `OPTIONS` répond 204 ; CORS uniquement si `ALLOWED_ORIGIN` est défini.
- **Logs structurés** (une ligne JSON) sans donnée personnelle : pas de signature, de message signé, de nonce, de clé ni d'IP ; un wallet n'apparaît que par ses 4 premiers caractères.

## Workflow Git

Branche `dev`, puis Pull Request vers `main`. Aucun push direct sur `main`, jamais de force-push.

---

Jeu basé sur des données de marché. Pas un conseil d'achat ou de vente. Data by CoinGecko.

### Fonctionnement sans variables d'environnement

- Sans `COINGECKO_API_KEY`, le proxy utilise l'API publique CoinGecko sans clé (`https://api.coingecko.com/api/v3`, mêmes endpoints et paramètres). Avec la clé, il utilise `pro-api.coingecko.com`. La source est indiquée par le champ JSON `source` (`"pro"` ou `"public"`) et l'en-tête `x-data-source`.
- Sans les variables Upstash, le cache est en mémoire par instance (niveau du jour figé à la première génération, marchés en cache 60 s) et la limite de débit est en mémoire. `GET /api/leaderboard` renvoie alors `{available:false}` et `POST /api/score` renvoie 503 `score_storage_unavailable`.
