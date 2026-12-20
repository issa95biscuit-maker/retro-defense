const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname)

// Cache transforms per project; the machine-wide Metro cache can serve stale transforms from other projects.
config.cacheStores = ({ FileStore }) => [
  new FileStore({ root: path.join(__dirname, 'node_modules', '.cache', 'metro') }),
]

if (!config.resolver.assetExts.includes('wasm')) config.resolver.assetExts.push('wasm')

/** Modules natifs Android : stubs uniquement pour le bundle web. L'app native n'est pas affectée. */
const WEB_STUBS = {
  'react-native-quick-crypto': path.resolve(__dirname, 'web/stubs/quick-crypto.js'),
  '@wallet-ui/react-native-web3js': path.resolve(__dirname, 'web/stubs/wallet-ui.js'),
  '@solana-mobile/mobile-wallet-adapter-protocol-web3js': path.resolve(__dirname, 'web/stubs/mwa.js'),
  '@solana-mobile/mobile-wallet-adapter-protocol': path.resolve(__dirname, 'web/stubs/mwa.js'),
}

const upstream = config.resolver.resolveRequest
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && WEB_STUBS[moduleName]) {
    return { filePath: WEB_STUBS[moduleName], type: 'sourceFile' }
  }
  if (upstream) return upstream(context, moduleName, platform)
  return context.resolveRequest(context, moduleName, platform)
}

module.exports = config
