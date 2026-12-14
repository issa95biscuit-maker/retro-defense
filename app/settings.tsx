import Constants from 'expo-constants'
import { useRouter } from 'expo-router'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CoinGeckoAttribution, Disclaimer } from '@/components/legal'
import { NeonButton } from '@/components/neon-button'
import { PROXY_URL } from '@/src/api/proxy'
import { haptic } from '@/src/render/haptics'
import { getSettings, subscribeSettings, updateSettings } from '@/src/settings'
import { colors, sizes } from '@/src/theme'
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
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.row}>
        <View style={styles.col}>
          <Text style={styles.title}>Réglages</Text>
          <View style={[styles.panel, styles.line]}>
            <Text style={styles.txt}>Vibrations</Text>
            <Switch
              value={haptics}
              onValueChange={(v) => {
                void updateSettings({ haptics: v })
                if (v) haptic.test()
              }}
              trackColor={{ true: colors.accent, false: colors.switchTrackOff }}
              thumbColor={colors.text}
            />
          </View>
          <View style={[styles.panel, styles.line]}>
            <Text style={styles.txt}>Son</Text>
            <Text style={styles.dim}>n/d (pas de son dans cette version)</Text>
          </View>
          <NeonButton
            title="Retour"
            variant="ghost"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          />
        </View>
        <View style={[styles.col, styles.panel]}>
          <Text style={styles.h2}>Wallet</Text>
          <Text style={styles.txt}>{account ? ellipsify(account.address.toBase58()) : 'Non connecté'}</Text>
          {account ? (
            <NeonButton title="Déconnecter le wallet" variant="ghost" onPress={() => void onDisconnect()} />
          ) : null}
          {msg ? <Text style={styles.dim}>{msg}</Text> : null}
          <Text style={styles.h2}>À propos</Text>
          <Text style={styles.dim}>RETRO Defense · version {version}</Text>
          <Text style={styles.dim}>Classement : {PROXY_URL ? 'proxy configuré' : 'proxy non configuré (n/d)'}</Text>
          <Text style={styles.dim}>Données de marché : écosystème Solana, mises à jour chaque jour (UTC).</Text>
          <Disclaimer />
          <CoinGeckoAttribution />
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  row: { flexDirection: 'row', gap: sizes.gap * 2, padding: sizes.pad * 2 },
  col: { flex: 1, gap: sizes.gap },
  panel: {
    backgroundColor: colors.panel,
    borderColor: colors.panelBorder,
    borderWidth: 1,
    borderRadius: sizes.radius,
    padding: sizes.pad,
    gap: sizes.gap,
  },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.accent, fontSize: sizes.font.xl, fontWeight: '800' },
  h2: { color: colors.text, fontSize: sizes.font.lg, fontWeight: '700' },
  txt: { color: colors.text, fontSize: sizes.font.md },
  dim: { color: colors.textDim, fontSize: sizes.font.sm },
})
