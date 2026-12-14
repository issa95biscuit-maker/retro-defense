# RETRO Defense

Tower defense mobile **robots contre aliens** (Android natif, Expo / React Native, Solana Mobile).
Chaque jour (UTC), un **niveau du jour** unique est généré à partir des vraies données de marché CoinGecko de l'écosystème Solana.

> Jeu basé sur des données de marché. Pas un conseil d'achat ou de vente.
> On joue pour des points : aucune mise, aucun achat, aucune récompense en crypto.

**Data by [CoinGecko](https://www.coingecko.com)**

## Structure
- `/app` — écrans (expo-router)
- `/src/game` — logique du jeu en TypeScript pur (testée avec Jest)
- `/src/render` — rendu Skia
- `/src/theme.ts` — couleurs et tailles
- `/proxy` — projet Vercel séparé `retro-defense-proxy` (CoinGecko + Upstash Redis)

## Démarrer
```bash
cp .env.example .env          # EXPO_PUBLIC_PROXY_URL
npm install
npm test
npm run android               # build de dev sur émulateur / appareil
```
Proxy :
```bash
cd proxy && npm install && npm test
```
Variables du proxy (posées dans Vercel, en Sensitive) : voir `proxy/.env.example`.

_README complet à l'étape J5._

## API du proxy
- `GET /api/daily-level` — niveau du jour (même niveau pour tout le monde, cache Redis `rd:level:AAAA-MM-JJ`).
- `GET /api/markets` — liste allégée des marchés (cache 60 s).
- `GET /api/leaderboard?date=AAAA-MM-JJ` — top 50 du jour.
- `POST /api/score` — corps `{ message, signature, publicKey }`. Le message signé par le wallet (MWA `signMessages`) est exactement
  `RETRO Defense | date:AAAA-MM-JJ | score:N | wallet:ADRESSE | nonce:UUID` (voir `src/api/scoreMessage.ts`, identique à `proxy/lib/score/message.ts`).
  Le proxy vérifie la signature (tweetnacl + bs58), la date du jour (UTC), le nonce unique, la plausibilité du score (borné par le niveau du jour),
  le quota (10 envois par jour et par wallet) et garde le meilleur score par wallet. Réglages dans `proxy/lib/balance.ts`.
  Réponses : 200, 400, 401, 409 (nonce déjà utilisé), 413, 422 (score refusé), 429, 503.

## Workflow Git
Branche `dev`, puis Pull Request vers `main`. Aucun push direct sur `main`.
