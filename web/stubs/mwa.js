/** Stub web : Mobile Wallet Adapter est Android uniquement. */
function unavailable() {
  return Promise.reject(new Error('wallet_web_disabled'))
}

module.exports = {
  transact: unavailable,
  SolanaMobileWalletAdapterProtocolError: class SolanaMobileWalletAdapterProtocolError extends Error {},
  SolanaMobileWalletAdapterProtocolErrorCode: {},
}
