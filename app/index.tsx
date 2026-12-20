import { useCallback, useEffect, useState } from 'react'
import { Platform, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { colors, fonts, scaledFont, sizes, space, themeColor, type TextSize } from '@/src/theme'
import { fetchDailyLevel, fmtPct, PROXY_URL } from '@/src/api/proxy'
import { setDailyLevel } from '@/src/api/session'
import { tokenText, alienNameFr, levelLabels, waveCountLabel } from '@/src/game/view'
import { CoinGeckoAttribution, Disclaimer } from '@/components/legal'
import { HeroArt } from '@/components/hero-art'
import { NeonButton } from '@/components/neon-button'
import { Panel } from '@/components/panel'
import { Logo3D } from '@/components/logo-3d'
import { useTilt } from '@/components/use-tilt'
import Animated, { FlipInXUp, FlipInYLeft, useAnimatedStyle } from 'react-native-reanimated'
import { getSettings, subscribeSettings } from '@/src/settings'
import { loadFirstRun } from '@/src/best'
import { loadShouldAutoShowHelp } from '@/src/help'
import { Screen } from '@/components/screen'
import { StateView } from '@/components/state-view'
import type { DailyLevel, LevelResult } from '@/src/game/level-types'
import { AppConfig } from '@/constants/app-config'
import { formatError } from '@/utils/format-error'

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`

export default function HomeScreen() {
  const { account, connect, disconnect, signIn } = useMobileWallet()
  const [level, setLevel] = useState<LevelResult | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const router = useRouter()
  const [hi] = useState(() => getSettings().quality !== 'low')
  const [cb, setCb] = useState(() => getSettings().colorblind)
  const [textSize, setTextSize] = useState(() => getSettings().textSize)
  useEffect(
    () =>
      subscribeSettings((s) => {
        setCb(s.colorblind)
        setTextSize(s.textSize)
      }),
    [],
  )
  const smFont = { fontSize: scaledFont(sizes.font.sm, textSize) }
  const xsFont = { fontSize: scaledFont(sizes.font.xs, textSize) }
  const tilt = useTilt(hi)
  const heroStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -tilt.get() * sizes.logo3d.parallaxPx }] }))

  useEffect(() => {
    let alive = true
    void fetchDailyLevel().then((r) => {
      if (!alive) return
      setDailyLevel(r.kind === 'ok' ? r.level : null)
      setLevel(r)
    })
    return () => {
      alive = false
    }
  }, [])
  // 1er lancement : Entraînement en bouton principal (relu au retour sur l'accueil)
  const [firstRun, setFirstRun] = useState(false)
  useFocusEffect(
    useCallback(() => {
      let alive = true
      void loadFirstRun().then((v) => {
        if (alive) setFirstRun(v)
      })
      return () => {
        alive = false
      }
    }, []),
  )
  // Aide « Comment jouer » ouverte automatiquement une seule fois (l'écran d'aide pose le drapeau)
  useEffect(() => {
    let alive = true
    void loadShouldAutoShowHelp().then((v) => {
      if (alive && v) router.push('/help')
    })
    return () => {
      alive = false
    }
  }, [router])
  const reload = useCallback(() => {
    setLevel(null)
    void fetchDailyLevel().then((r) => {
      setDailyLevel(r.kind === 'ok' ? r.level : null)
      setLevel(r)
    })
  }, [])

  async function onConnect() {
    setMsg(null)
    try {
      if (account) {
        await disconnect()
        return
      }
      try {
        // Sign-In With Solana : autorisation MWA + signature en une seule demande (aucune transaction)
        await signIn({ domain: 'retro-defense.app', uri: AppConfig.uri, statement: 'Connexion à RETRO Defense' })
      } catch {
        await connect() // wallet sans SIWS : simple autorisation
      }
      setMsg('Wallet connecté')
    } catch (e) {
      setMsg(formatError(e))
    }
  }

  const ok = level?.kind === 'ok' ? level.level : null
  const play = (mode: 'daily' | 'training') =>
    router.push({ pathname: '/game', params: { mode, run: String(Date.now()) } })

  return (
    <Screen>
      <View style={styles.row}>
        <View style={styles.left}>
          <Logo3D hi={hi} tiltX={tilt} />
          <Text style={[styles.tag, smFont]}>Robots contre aliens · le marché crée ton niveau du jour</Text>
          <Animated.View style={heroStyle}>
            <HeroArt />
          </Animated.View>
          {firstRun ? (
            <>
              <NeonButton
                title="▶ ENTRAÎNEMENT"
                pulse
                accessibilityLabel="Commencer par l’Entraînement"
                onPress={() => play('training')}
              />
              <Text style={[styles.start, smFont]}>Commence ici : une partie d’entraînement pour apprendre.</Text>
            </>
          ) : (
            <>
              <NeonButton
                title="▶ JOUER LE NIVEAU DU JOUR"
                disabled={!ok}
                pulse={!!ok}
                accessibilityLabel="Jouer le niveau du jour"
                onPress={() => play('daily')}
              />
              {!ok ? (
                <Text style={[styles.hint, xsFont]}>
                  {level === null
                    ? 'Chargement du niveau du jour…'
                    : 'Niveau du jour indisponible : lance l’Entraînement.'}
                </Text>
              ) : null}
            </>
          )}
          <View style={styles.btnRow}>
            {firstRun ? (
              <NeonButton
                small
                variant="ghost"
                title="NIVEAU DU JOUR"
                disabled={!ok}
                accessibilityLabel="Jouer le niveau du jour"
                style={styles.flex}
                onPress={() => play('daily')}
              />
            ) : (
              <NeonButton
                small
                variant="ghost"
                title="ENTRAÎNEMENT"
                style={styles.flex}
                onPress={() => play('training')}
              />
            )}
            <NeonButton
              small
              variant="ghost"
              title="CLASSEMENT"
              style={styles.flex}
              onPress={() => router.push('/leaderboard')}
            />
            <NeonButton
              small
              variant="ghost"
              title="RÉGLAGES"
              style={styles.flex}
              onPress={() => router.push('/settings')}
            />
          </View>
          <NeonButton
            small
            variant="ghost"
            title="? COMMENT JOUER"
            accessibilityLabel="Comment jouer"
            onPress={() => router.push('/help')}
          />
          {Platform.OS !== 'web' ? (
            <>
              <NeonButton
                small
                variant="ghost"
                title={account ? 'DÉCONNECTER ' + short(account.address.toString()) : 'CONNECTER LE WALLET'}
                accessibilityLabel={account ? 'Déconnecter le wallet' : 'Connecter le wallet'}
                onPress={() => void onConnect()}
              />
              {msg ? <Text style={[styles.hint, xsFont]}>{msg}</Text> : null}
            </>
          ) : (
            <Text style={[styles.hint, xsFont]}>Démo web : jouable sans wallet.</Text>
          )}
        </View>

        <View style={styles.right}>
          <Panel title="NIVEAU DU JOUR" tone="magenta">
            {level === null ? (
              <StateView kind="loading" message="Lecture des marchés CoinGecko" />
            ) : ok ? (
              <DailyCard level={ok} cb={cb} textSize={textSize} />
            ) : (
              <StateView
                kind="offline"
                title="DONNÉES INDISPONIBLES"
                message={
                  PROXY_URL
                    ? 'Impossible de joindre le serveur de niveaux. L’Entraînement reste disponible.'
                    : 'EXPO_PUBLIC_PROXY_URL non défini. L’Entraînement reste disponible.'
                }
                onRetry={reload}
              />
            )}
          </Panel>
          <CoinGeckoAttribution style={[styles.attr, smFont]} />
        </View>
      </View>
      <Disclaimer />
    </Screen>
  )
}

function DailyCard({ level, cb, textSize }: { level: DailyLevel; cb: boolean; textSize: TextSize }) {
  const smFont = { fontSize: scaledFont(sizes.font.sm, textSize) }
  const xsFont = { fontSize: scaledFont(sizes.font.xs, textSize) }
  const labels = levelLabels(level)
  const sol = level.sol?.change24h ?? null
  const upCol = themeColor('up', cb)
  const downCol = themeColor('down', cb)
  const bossCol = themeColor('boss', cb)
  const alienCol: Record<string, string> = {
    rapide: themeColor('fast', cb),
    tank: themeColor('tank', cb),
    volant: themeColor('flyer', cb),
  }
  const solColor = sol === null ? colors.textDim : sol < 0 ? downCol : upCol
  const waves = level.waves ?? []
  return (
    <View style={styles.card}>
      <View style={styles.kpis}>
        <Kpi label="SOL 24 H" value={(sol === null ? '' : sol < 0 ? '▼ ' : '▲ ') + fmtPct(sol)} color={solColor} />
        <Kpi delay={sizes.ui3d.flipStaggerMs} label="VAGUES" value={String(waves.length)} color={colors.warn} />
        <Kpi
          delay={sizes.ui3d.flipStaggerMs * 2}
          label="BOSS"
          value={level.boss ? 'OUI' : 'NON'}
          color={level.boss ? bossCol : colors.textDim}
        />
      </View>
      {level.bearMarket ? (
        <Text style={[styles.badge, { color: themeColor('danger', cb) }]}>MARCHÉ BAISSIER</Text>
      ) : null}
      <View style={styles.chips}>
        {waves.map((w, i) => {
          const l = labels.waves[i]
          const ac = alienCol[w?.alienType ?? ''] ?? colors.textDim
          return (
            <Animated.View
              key={i}
              entering={FlipInXUp.delay(i * sizes.ui3d.flipStaggerMs).duration(sizes.ui3d.flipMs)}
              style={[styles.chip, { borderColor: ac }]}
            >
              <Text style={styles.chipHead}>
                V{i + 1} <Text style={{ color: ac }}>{alienNameFr(w?.alienType).toUpperCase()}</Text> ×
                {waveCountLabel(w?.alienType, w?.count)}
              </Text>
              <Text
                style={[
                  styles.chipTok,
                  xsFont,
                  { color: l?.down ? downCol : l?.down === false ? upCol : colors.textDim },
                ]}
                numberOfLines={1}
              >
                {l ? tokenText(l) : 'n/d'}
              </Text>
            </Animated.View>
          )
        })}
      </View>
      {level.boss ? (
        <Text style={[styles.small, smFont]}>
          Rug Mothership :{' '}
          <Text style={{ color: bossCol }}>
            {labels.boss ? labels.boss.symbol + ' ' + labels.boss.pct : (level.boss.token?.symbol ?? 'n/d')}
          </Text>
        </Text>
      ) : null}
      {(level.robotBuffs ?? []).map((b) => (
        <Text key={b.robot} style={[styles.small, smFont]}>
          Bonus {b.robot} :{' '}
          <Text style={{ color: upCol }}>
            {(b.token?.symbol ?? 'n/d').toUpperCase()} {fmtPct(b.token?.change24h)}
          </Text>
        </Text>
      ))}
      <Text style={[styles.dim, xsFont]}>
        {level.date} (UTC) · données {level.dataTimestamp ? level.dataTimestamp.slice(0, 16).replace('T', ' ') : 'n/d'}
      </Text>
      {level.stale ? <Text style={{ color: colors.warn }}>Données d’hier : source indisponible</Text> : null}
    </View>
  )
}

function Kpi({ label, value, color, delay = 0 }: { label: string; value: string; color: string; delay?: number }) {
  return (
    <Animated.View
      entering={FlipInYLeft.delay(delay).duration(sizes.ui3d.flipMs)}
      style={styles.kpi}
      accessible
      accessibilityLabel={label + ' ' + value}
    >
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={[styles.kpiValue, { color }]} numberOfLines={1}>
        {value}
      </Text>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.xl },
  left: { flex: 1, gap: space.md },
  right: { flex: 1, gap: space.sm },
  flex: { flex: 1 },
  btnRow: { flexDirection: 'row', gap: space.sm },
  tag: { color: colors.textDim, fontSize: sizes.font.sm },
  hint: { color: colors.textDim, fontSize: sizes.font.xs },
  start: { color: colors.accent, fontSize: sizes.font.sm, fontWeight: 'bold' },
  attr: { color: colors.accent, fontSize: sizes.font.sm, textDecorationLine: 'underline' },
  card: { gap: space.sm },
  kpis: { flexDirection: 'row', gap: space.sm },
  kpi: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: sizes.radius,
    padding: space.sm,
    gap: space.xs,
    backgroundColor: colors.bg,
  },
  kpiLabel: { color: colors.textDim, fontFamily: fonts.pixel, fontSize: sizes.pixel.xs },
  kpiValue: { fontFamily: fonts.pixel, fontSize: sizes.pixel.sm },
  badge: { fontFamily: fonts.pixel, fontSize: sizes.pixel.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  chip: {
    borderWidth: 1,
    borderRadius: sizes.radius / 2,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    backgroundColor: colors.bg,
    minWidth: 96,
  },
  chipHead: { color: colors.text, fontFamily: fonts.pixel, fontSize: sizes.pixel.xs },
  chipTok: { fontSize: sizes.font.xs, marginTop: 2 },
  small: { color: colors.text, fontSize: sizes.font.sm },
  dim: { color: colors.textDim, fontSize: sizes.font.xs },
})
