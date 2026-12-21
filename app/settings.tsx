import Constants from 'expo-constants'
import { useRouter } from 'expo-router'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useEffect, useState } from 'react'
import { Platform, StyleSheet, Switch, Text, View } from 'react-native'
import { CoinGeckoAttribution, Disclaimer } from '@/components/legal'
import { NeonButton } from '@/components/neon-button'
import { Panel } from '@/components/panel'
import { PixelTitle } from '@/components/pixel-title'
import { Screen } from '@/components/screen'
import { PROXY_URL } from '@/src/api/proxy'
import { playSfx } from '@/src/audio/sound'
import { HELP_ALIENS } from '@/src/help'
import { haptic } from '@/src/render/haptics'
import { getSettings, subscribeSettings, updateSettings } from '@/src/settings'
import { colors, fonts, scaledFont, sizes, space, themeColor, type TextSize } from '@/src/theme'
import { ellipsify } from '@/src/wallet-format'

/** Réglages : audio, vibrations, qualité, accessibilité, wallet, mentions, version. Persistés avec AsyncStorage. */
export default function SettingsScreen() {
  const router = useRouter()
  const { account, disconnect } = useMobileWallet()
  const [st, setSt] = useState(getSettings())
  const haptics = st.haptics
  const txtSize = { fontSize: scaledFont(sizes.font.md, st.textSize) }
  const dimSize = { fontSize: scaledFont(sizes.font.sm, st.textSize) }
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
          <Panel title="AUDIO & RETOUR" tone="accent">
            <Toggle
              label="Son"
              value={st.sound}
              textSize={st.textSize}
              onChange={(v) => {
                void updateSettings({ sound: v })
                if (v) playSfx('click')
              }}
            />
            <Toggle label="Musique" value={st.music} textSize={st.textSize} onChange={(v) => void updateSettings({ music: v })} />
            <Toggle
              label="Vibrations"
              value={haptics}
              textSize={st.textSize}
              onChange={(v) => {
                void updateSettings({ haptics: v })
                if (v) haptic.test()
              }}
            />
          </Panel>
          <Panel title="AFFICHAGE & ACCESSIBILITÉ" tone="warn">
            <View style={styles.line}>
              <Text style={[styles.txt, txtSize]}>Qualité graphique</Text>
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
            <Text style={[styles.dim, dimSize]}>
              Basse : sans brouillard, halos, horizon animé ni reflets (téléphones modestes).
            </Text>
            <View style={styles.divider} />
            <Toggle
              label="Mode daltonien"
              value={st.colorblind}
              textSize={st.textSize}
              onChange={(v) => void updateSettings({ colorblind: v })}
            />
            <Text style={[styles.dim, dimSize]}>
              Palette bleu / orange à fort contraste (aliens, hausse/baisse, grille).
            </Text>
            <View style={styles.swatchRow} accessibilityLabel="Aperçu de la palette active">
              {HELP_ALIENS.map((a) => {
                const c = themeColor(a.colorKey, st.colorblind)
                return (
                  <View key={a.id} style={[styles.swatch, { borderColor: c }]}>
                    <Text style={[styles.swatchTxt, { color: c, fontSize: dimSize.fontSize }]}>
                      {a.symbol} {a.name}
                    </Text>
                  </View>
                )
              })}
            </View>
            <View style={styles.divider} />
            <View style={styles.line}>
              <Text style={[styles.txt, txtSize]}>Taille du texte</Text>
              <View style={styles.seg} accessibilityRole="radiogroup">
                {(['normal', 'large'] as const).map((t) => (
                  <NeonButton
                    key={t}
                    small
                    variant={st.textSize === t ? 'primary' : 'ghost'}
                    title={t === 'normal' ? 'NORMALE' : 'GRANDE'}
                    accessibilityLabel={'Taille du texte ' + (t === 'normal' ? 'normale' : 'grande')}
                    onPress={() => void updateSettings({ textSize: t })}
                  />
                ))}
              </View>
            </View>
            <Text style={[styles.dim, dimSize]}>
              Grande : agrandit les textes et indications (+20 %, sans toucher au score).
            </Text>
          </Panel>
          <View style={styles.actions}>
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
        </View>
        <View style={styles.col}>
          {Platform.OS !== 'web' ? (
            <Panel title="WALLET" tone="magenta">
              <Text style={[styles.txt, txtSize]}>
                {account ? ellipsify(account.address.toBase58()) : 'Non connecté'}
              </Text>
              {account ? (
                <NeonButton
                  small
                  title="DÉCONNECTER"
                  accessibilityLabel="Déconnecter le wallet"
                  variant="ghost"
                  onPress={() => void onDisconnect()}
                />
              ) : null}
              {msg ? <Text style={[styles.dim, dimSize]}>{msg}</Text> : null}
            </Panel>
          ) : (
            <Panel title="DÉMO WEB" tone="magenta">
              <Text style={[styles.txt, txtSize]}>
                Jouable sans wallet. Le classement signé reste réservé à l’appli Android.
              </Text>
            </Panel>
          )}
          <Panel title="À PROPOS">
            <Text style={styles.about}>RETRO Defense · version {version}</Text>
            <Text style={[styles.dim, dimSize]}>
              Classement : {PROXY_URL ? 'proxy configuré' : 'proxy non configuré (n/d)'}
            </Text>
            <Text style={[styles.dim, dimSize]}>
              Données de marché : écosystème Solana, mises à jour chaque jour (UTC).
            </Text>
            <Disclaimer />
            <CoinGeckoAttribution />
          </Panel>
        </View>
      </View>
    </Screen>
  )
}

function Toggle({
  label,
  value,
  textSize,
  onChange,
}: {
  label: string
  value: boolean
  textSize: TextSize
  onChange: (v: boolean) => void
}) {
  return (
    <View style={styles.line}>
      <Text style={[styles.txt, { fontSize: scaledFont(sizes.font.md, textSize) }]}>{label}</Text>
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
  divider: { height: 1, backgroundColor: colors.panelBorder, marginVertical: space.xs },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  swatch: {
    borderWidth: 1,
    borderRadius: sizes.radius,
    backgroundColor: colors.lane,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  swatchTxt: { fontWeight: '700' },
  actions: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  txt: { color: colors.text, fontSize: sizes.font.md },
  about: { color: colors.text, fontFamily: fonts.pixel, fontSize: sizes.pixel.xs },
  dim: { color: colors.textDim, fontSize: sizes.font.sm },
})
