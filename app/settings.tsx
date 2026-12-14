import Constants from 'expo-constants'
import { useRouter } from 'expo-router'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useEffect, useState } from 'react'
import { StyleSheet, Switch, Text, View } from 'react-native'
import { CoinGeckoAttribution, Disclaimer } from '@/components/legal'
import { NeonButton } from '@/components/neon-button'
import { Panel } from '@/components/panel'
import { PixelTitle } from '@/components/pixel-title'
import { Screen } from '@/components/screen'
import { PROXY_URL } from '@/src/api/proxy'
import { haptic } from '@/src/render/haptics'
import { getSettings, subscribeSettings, updateSettings } from '@/src/settings'
import { colors, fonts, sizes, space } from '@/src/theme'
import { ellipsify } from '@/src/wallet-format'

/** Réglages : vibrations, son (n/d), wallet, mentions, version. Persistés avec AsyncStorage. */
export default function SettingsScreen() {
  const router = useRouter()
  const { account, disconnect } = useMobileWallet()
  const [haptics, setHaptics] = useState(getSettings().haptics)
  const [msg, setMsg] = useState<string | null>(null)
  const version = Constants.expoConfig?.version ?? 'n/d'

  useEffect(() => subscribeSettings((s) => setHaptics(s.haptics)), [])

  async function onDisconnect() {
    try {
      await disconnect()
      setMsg('Wallet déconnecté.')
    } catch {
      setMsg('Déconnexion impossible pour le moment.')
    }
  }

  return (
    <Screen>
      <View style={styles.row}>
        <View style={styles.col}>
          <PixelTitle size="lg">RÉGLAGES</PixelTitle>
          <Panel>
            <View style={styles.line}>
              <Text style={styles.txt}>Vibrations</Text>
              <Switch
                accessibilityLabel="Vibrations"
                value={haptics}
                onValueChange={(v) => {
                  void updateSettings({ haptics: v })
                  if (v) haptic.test()
                }}
                trackColor={{ true: colors.accent, false: colors.switchTrackOff }}
                thumbColor={colors.text}
              />
            </View>
          </Panel>
          <Panel>
            <View style={styles.line}>
              <Text style={styles.txt}>Son</Text>
              <Text style={styles.dim}>n/d (pas de son dans cette version)</Text>
            </View>
          </Panel>
          <NeonButton
            title="RETOUR"
            variant="ghost"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          />
        </View>
        <View style={styles.col}>
          <Panel title="WALLET" tone="magenta">
            <Text style={styles.txt}>{account ? ellipsify(account.address.toBase58()) : 'Non connecté'}</Text>
            {account ? (
              <NeonButton
                small
                title="DÉCONNECTER"
                accessibilityLabel="Déconnecter le wallet"
                variant="ghost"
                onPress={() => void onDisconnect()}
              />
            ) : null}
            {msg ? <Text style={styles.dim}>{msg}</Text> : null}
          </Panel>
          <Panel title="À PROPOS">
            <Text style={styles.about}>RETRO Defense · version {version}</Text>
            <Text style={styles.dim}>Classement : {PROXY_URL ? 'proxy configuré' : 'proxy non configuré (n/d)'}</Text>
            <Text style={styles.dim}>Données de marché : écosystème Solana, mises à jour chaque jour (UTC).</Text>
            <Disclaimer />
            <CoinGeckoAttribution />
          </Panel>
        </View>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.xl },
  col: { flex: 1, gap: space.md },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  txt: { color: colors.text, fontSize: sizes.font.md },
  about: { color: colors.text, fontFamily: fonts.pixel, fontSize: sizes.pixel.xs },
  dim: { color: colors.textDim, fontSize: sizes.font.sm },
})
