/**
 * Stub web de @wallet-ui/react-native-web3js.
 * La démo navigateur est sans wallet : aucun import MWA / Solana Mobile.
 */
const React = require('react')

function MobileWalletProvider({ children }) {
  return children
}

function useMobileWallet() {
  return {
    account: undefined,
    accounts: [],
    connect: async () => {
      throw new Error('wallet_web_disabled')
    },
    disconnect: async () => undefined,
    signIn: async () => {
      throw new Error('wallet_web_disabled')
    },
    signMessages: async () => {
      throw new Error('wallet_web_disabled')
    },
  }
}

module.exports = {
  MobileWalletProvider,
  useMobileWallet,
}
