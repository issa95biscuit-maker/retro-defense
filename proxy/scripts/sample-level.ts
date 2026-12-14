// Affiche un niveau généré à partir des données de TEST (pas de réseau, pas de clé).
import { generateLevel } from '../lib/level';
import { fixtureCoins } from '../tests/fixture';

console.log(JSON.stringify(generateLevel(fixtureCoins(), { change24h: -2.1, price: null }, new Date()), null, 2));
