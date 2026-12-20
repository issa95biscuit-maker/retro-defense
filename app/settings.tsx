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
  const [st, setSt] = useState(getSettings())
  const haptics = st.haptics
  const [msg, setMsg] = useState<string | null>(null)
  const version = Constants.expoConfig?.version ?? 'n/d'

  useEffect(() => subscribeSettings(setSt), [])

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
              <Text style={styles.txt}>Qualité graphique</Text>
              <View style={styles.seg} accessibilityRole="radiogroup">
                {(['high', 'low'] as const).map((q) => (
                  <NeonButton
                    key={q}
                    small
                    variant={st.quality === q ? 'primary' : 'ghost'}
                    title={q === 'high' ? 'HAUTE' : 'BASSE'}
                    accessibilityLabel={'Qualité graphique ' + (q === 'high' ? 'haute' : 'basse')}
                    onPress={() => void updateSettings({ quality: q })}
                  />
                ))}
              </View>
            </View>
            <Text style={styles.dim}>
              Basse : sans brouillard, halos, horizon animé ni reflets (téléphones modestes).
            </Text>
          </Panel>
          <Panel>
            <Toggle
              label="Mode daltonien"
              value={st.colorblind}
              onChange={(v) => void updateSettings({ colorblind: v })}
            />
            <Text style={styles.dim}>
              Palette bleu / orange à fort contraste (aliens, hausse/baisse, grille).
            </Text>
          </Panel>
          <Panel>
            <Toggle label="Son" value={st.sound} onChange={(v) => void updateSettings({ sound: v })} />
            <Toggle label="Musique" value={st.music} onChange={(v) => void updateSettings({ music: v })} />
          </Panel>
          <NeonButton
            small
            variant="ghost"
            title="? COMMENT JOUER"
            accessibilityLabel="Comment jouer"
            onPress={() => router.push('/help')}
          />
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

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.line}>
      <Text style={styles.txt}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.accent, false: colors.switchTrackOff }}
        thumbColor={colors.text}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  seg: { flexDirection: 'row', gap: space.sm },
  row: { flexDirection: 'row', gap: space.xl },
  col: { flex: 1, gap: space.md },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  txt: { color: colors.text, fontSize: sizes.font.md },
  about: { color: colors.text, fontFamily: fonts.pixel, fontSize: sizes.pixel.xs },
  dim: { color: colors.textDim, fontSize: sizes.font.sm },
})
