import Constants from 'expo-constants'
import { useRouter } from 'expo-router'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useEffect, useMemo, useState } from 'react'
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
import {
  DEFAULT_SETTINGS,
  getSettings,
  isDefaultSettings,
  settingsSummaryPills,
  subscribeSettings,
  updateSettings,
  type SettingsPill,
} from '@/src/settings'
import { colors, fonts, scaledFont, sizes, space, themeColor, type TextSize } from '@/src/theme'
import { ellipsify } from '@/src/wallet-format'

function pillColor(tone: SettingsPill['tone'], colorblind: boolean): string {
  if (tone === 'up') return themeColor('up', colorblind)
  if (tone === 'warn') return themeColor('warn', colorblind)
  if (tone === 'gold') return themeColor('gold', colorblind)
  return colors.textDim
}

/** Réglages : audio, vibrations, qualité, accessibilité, wallet, mentions, version. Persistés avec AsyncStorage. */
export default function SettingsScreen() {
  const router = useRouter()
  const { account, disconnect } = useMobileWallet()
  const [st, setSt] = useState(getSettings())
  const [msg, setMsg] = useState<string | null>(null)
  const [resetNote, setResetNote] = useState(false)
  const version = Constants.expoConfig?.version ?? 'n/d'

  const txtSize = { fontSize: scaledFont(sizes.font.md, st.textSize) }
  const dimSize = { fontSize: scaledFont(sizes.font.sm, st.textSize) }
  const xsSize = { fontSize: scaledFont(sizes.font.xs, st.textSize) }
  const upColor = themeColor('up', st.colorblind)
  const downColor = themeColor('down', st.colorblind)
  const pills = useMemo(() => settingsSummaryPills(st), [st])
  const isDefault = useMemo(() => isDefaultSettings(st), [st])

  useEffect(() => subscribeSettings(setSt), [])

  async function onDisconnect() {
    try {
      await disconnect()
      setMsg('Wallet déconnecté.')
    } catch {
      setMsg('Déconnexion impossible pour le moment.')
    }
  }

  function onReset() {
    void updateSettings(DEFAULT_SETTINGS)
    playSfx('click')
    setResetNote(true)
  }

  return (
    <Screen>
      <View style={styles.header}>
        <PixelTitle size="lg">RÉGLAGES</PixelTitle>
        <View style={styles.metaPills} accessibilityLabel="Résumé des réglages actifs">
          {pills.map((p) => {
            const c = pillColor(p.tone, st.colorblind)
            return (
              <View key={p.id} style={[styles.metaPill, { borderColor: p.tone === 'dim' ? colors.panelBorder : c }]}>
                <Text style={[styles.metaPillTxt, xsSize, { color: c }]}>{p.label}</Text>
              </View>
            )
          })}
        </View>
      </View>

      <View style={styles.row}>
        <View style={styles.col}>
          <Panel title="AUDIO & RETOUR" tone="accent">
            <Toggle
              icon="♪"
              label="Son"
              hint="Tirs, poses, alertes et interface"
              value={st.sound}
              colorblind={st.colorblind}
              textSize={st.textSize}
              onChange={(v) => {
                setResetNote(false)
                void updateSettings({ sound: v })
                if (v) playSfx('click')
              }}
            />
            <Toggle
              icon="♫"
              label="Musique"
              hint="Bande-son rétro en partie"
              value={st.music}
              colorblind={st.colorblind}
              textSize={st.textSize}
              onChange={(v) => {
                setResetNote(false)
                void updateSettings({ music: v })
              }}
            />
            <Toggle
              icon="≈"
              label="Vibrations"
              hint="Retours tactiles aux actions clés"
              value={st.haptics}
              colorblind={st.colorblind}
              textSize={st.textSize}
              onChange={(v) => {
                setResetNote(false)
                void updateSettings({ haptics: v })
                if (v) haptic.test()
              }}
            />
          </Panel>

          <Panel title="AFFICHAGE & ACCESSIBILITÉ" tone="warn">
            <View style={styles.block}>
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
                      onPress={() => {
                        setResetNote(false)
                        void updateSettings({ quality: q })
                      }}
                    />
                  ))}
                </View>
              </View>
              <Text style={[styles.dim, dimSize]}>
                Basse : sans brouillard, halos, horizon animé ni reflets (téléphones modestes).
              </Text>
            </View>

            <View style={styles.block}>
              <Toggle
                icon="◐"
                label="Mode daltonien"
                hint="Palette bleu / orange à fort contraste (aliens, hausse/baisse, grille)."
                value={st.colorblind}
                colorblind={st.colorblind}
                textSize={st.textSize}
                compact
                onChange={(v) => {
                  setResetNote(false)
                  void updateSettings({ colorblind: v })
                }}
              />
              <View style={styles.swatchRow} accessibilityLabel="Aperçu de la palette active">
                <View style={[styles.swatch, { borderColor: upColor }]}>
                  <Text style={[styles.swatchTxt, { color: upColor, fontSize: dimSize.fontSize }]}>▲ Hausse</Text>
                </View>
                <View style={[styles.swatch, { borderColor: downColor }]}>
                  <Text style={[styles.swatchTxt, { color: downColor, fontSize: dimSize.fontSize }]}>▼ Baisse</Text>
                </View>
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
            </View>

            <View style={styles.block}>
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
                      onPress={() => {
                        setResetNote(false)
                        void updateSettings({ textSize: t })
                      }}
                    />
                  ))}
                </View>
              </View>
              <Text style={[styles.dim, dimSize]}>
                Grande : agrandit les textes et indications (+20 %, sans toucher au score).
              </Text>
            </View>
          </Panel>

          <View style={styles.actions}>
            <NeonButton
              small
              variant="ghost"
              title="? COMMENT JOUER"
              accessibilityLabel="Comment jouer"
              onPress={() => router.push('/help')}
            />
            {!isDefault ? (
              <NeonButton
                small
                variant="ghost"
                title="↺ DÉFAUTS"
                accessibilityLabel="Réinitialiser les réglages par défaut"
                onPress={onReset}
              />
            ) : null}
            <NeonButton
              title="RETOUR"
              variant="ghost"
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            />
          </View>
          {resetNote ? <Text style={[styles.dim, dimSize]}>Réglages par défaut restaurés.</Text> : null}
        </View>

        <View style={styles.col}>
          {Platform.OS !== 'web' ? (
            <Panel title="WALLET" tone="magenta">
              <View
                style={[
                  styles.statusCard,
                  {
                    borderColor: account ? upColor : colors.panelBorder,
                    borderLeftColor: account ? upColor : colors.panelBorder,
                  },
                ]}
              >
                <View style={styles.statusHead}>
                  <Text style={[styles.statusBadge, xsSize, { color: account ? upColor : colors.textDim }]}>
                    {account ? '● CONNECTÉ' : '○ HORS WALLET'}
                  </Text>
                </View>
                <Text style={[styles.walletAddr, txtSize]}>
                  {account ? ellipsify(account.address.toBase58()) : 'Non connecté'}
                </Text>
                {!account ? (
                  <Text style={[styles.dim, dimSize]}>
                    Connecte ton wallet depuis l’accueil pour envoyer ton score au classement du jour.
                  </Text>
                ) : null}
              </View>
              {account ? (
                <NeonButton
                  small
                  title="DÉCONNECTER"
                  accessibilityLabel="Déconnecter le wallet"
                  variant="ghost"
                  onPress={() => void onDisconnect()}
                />
              ) : null}
              {msg ? (
                <View style={styles.notice}>
                  <Text style={[styles.dim, dimSize]}>{msg}</Text>
                </View>
              ) : null}
            </Panel>
          ) : (
            <Panel title="DÉMO WEB" tone="magenta">
              <Text style={[styles.txt, txtSize]}>
                Jouable sans wallet. Le classement signé reste réservé à l’appli Android.
              </Text>
            </Panel>
          )}

          <Panel title="À PROPOS">
            <View style={styles.aboutHead}>
              <Text style={styles.about}>RETRO DEFENSE</Text>
              <View style={styles.versionPill}>
                <Text style={[styles.versionTxt, xsSize]}>v {version}</Text>
              </View>
            </View>
            <View style={styles.aboutRows}>
              <View style={styles.aboutRow}>
                <Text style={[styles.dim, dimSize]}>Classement</Text>
                <Text style={[styles.aboutVal, dimSize, { color: PROXY_URL ? upColor : colors.textDim }]}>
                  {PROXY_URL ? '● Proxy configuré' : '○ Proxy non configuré (n/d)'}
                </Text>
              </View>
              <Text style={[styles.dim, dimSize]}>
                Données de marché : écosystème Solana, mises à jour chaque jour (UTC).
              </Text>
            </View>
            <View style={styles.legalBox}>
              <Disclaimer />
              <CoinGeckoAttribution />
            </View>
          </Panel>
        </View>
      </View>
    </Screen>
  )
}

function Toggle({
  icon,
  label,
  hint,
  value,
  colorblind,
  textSize,
  compact = false,
  onChange,
}: {
  icon: string
  label: string
  hint: string
  value: boolean
  colorblind: boolean
  textSize: TextSize
  compact?: boolean
  onChange: (v: boolean) => void
}) {
  const activeColor = themeColor('up', colorblind)
  const content = (
    <View style={styles.line}>
      <View style={styles.toggleMeta}>
        <View style={styles.toggleTitleRow}>
          <Text style={[styles.toggleIcon, { color: value ? activeColor : colors.textDim }]}>{icon}</Text>
          <Text style={[styles.txt, { fontSize: scaledFont(sizes.font.md, textSize) }]}>{label}</Text>
        </View>
        <Text style={[styles.dim, { fontSize: scaledFont(sizes.font.xs, textSize) }]}>{hint}</Text>
      </View>
      <View style={styles.toggleRight}>
        <Text
          style={[
            styles.statePill,
            {
              color: value ? activeColor : colors.textDim,
              fontSize: scaledFont(sizes.font.xs, textSize),
            },
          ]}
        >
          {value ? 'ON' : 'OFF'}
        </Text>
        <Switch
          accessibilityLabel={label}
          value={value}
          onValueChange={onChange}
          trackColor={{ true: activeColor, false: colors.switchTrackOff }}
          thumbColor={colors.text}
        />
      </View>
    </View>
  )

  if (compact) return content
  return (
    <View
      style={[
        styles.toggleCard,
        {
          borderLeftColor: value ? activeColor : colors.panelBorder,
        },
      ]}
    >
      {content}
    </View>
  )
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  metaPills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  metaPill: {
    borderWidth: 1,
    borderRadius: sizes.radius,
    backgroundColor: colors.panel,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  metaPillTxt: { fontWeight: '700', letterSpacing: 0.5 },
  seg: { flexDirection: 'row', gap: space.sm },
  row: { flexDirection: 'row', gap: space.xl },
  col: { flex: 1, gap: space.md },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  toggleCard: {
    backgroundColor: colors.lane,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderLeftWidth: sizes.border * 1.5,
    borderRadius: sizes.radius,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  toggleMeta: { flex: 1, gap: 2 },
  toggleTitleRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  toggleIcon: { fontWeight: '800', width: 16, textAlign: 'center' },
  toggleRight: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  statePill: { fontWeight: '800', letterSpacing: 0.6, minWidth: 26, textAlign: 'right' },
  block: {
    backgroundColor: colors.lane,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: sizes.radius,
    padding: space.md,
    gap: space.sm,
  },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  swatch: {
    borderWidth: 1,
    borderRadius: sizes.radius,
    backgroundColor: colors.panel,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  swatchTxt: { fontWeight: '700' },
  actions: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  statusCard: {
    backgroundColor: colors.lane,
    borderWidth: 1,
    borderLeftWidth: sizes.border * 2,
    borderRadius: sizes.radius,
    padding: space.md,
    gap: space.xs,
  },
  statusHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statusBadge: { fontWeight: '800', letterSpacing: 0.6 },
  walletAddr: { color: colors.text, fontWeight: '700' },
  notice: {
    backgroundColor: colors.lane,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: sizes.radius,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  aboutHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  about: { color: colors.text, fontFamily: fonts.pixel, fontSize: sizes.pixel.xs },
  versionPill: {
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: sizes.radius,
    backgroundColor: colors.lane,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  versionTxt: { color: colors.accent, fontWeight: '700' },
  aboutRows: {
    backgroundColor: colors.lane,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: sizes.radius,
    padding: space.md,
    gap: space.xs,
  },
  aboutRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, flexWrap: 'wrap' },
  aboutVal: { fontWeight: '700' },
  legalBox: {
    borderTopWidth: 1,
    borderTopColor: colors.panelBorder,
    paddingTop: space.sm,
    gap: space.xs,
  },
  txt: { color: colors.text, fontSize: sizes.font.md, fontWeight: '600' },
  dim: { color: colors.textDim, fontSize: sizes.font.sm },
})
