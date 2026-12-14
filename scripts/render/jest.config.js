/** Rendu hors appareil des images de la documentation : npm run render:docs */
const path = require('path')
const root = path.resolve(__dirname, '../..')
module.exports = {
  rootDir: root,
  testEnvironment: 'node',
  roots: [path.join(root, 'scripts/render')],
  testMatch: ['**/render.test.ts'],
  testTimeout: 300000,
  moduleNameMapper: {
    '^@shopify/react-native-skia$': path.join(root, 'scripts/render/skia-shim.ts'),
    '^@/(.*)$': path.join(root, '$1'),
  },
  transform: {
    '^.+\\.ts$': [
      'ts-jest',
      {
        diagnostics: false,
        tsconfig: { strict: false, esModuleInterop: true, module: 'commonjs', types: ['jest', 'node'] },
      },
    ],
  },
}
