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

## Workflow Git
Branche `dev`, puis Pull Request vers `main`. Aucun push direct sur `main`.
