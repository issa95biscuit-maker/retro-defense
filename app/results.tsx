import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Share, StyleSheet, Text, View } from 'react-native'
import { CoinGeckoAttribution, Disclaimer } from '@/components/legal'
import { NeonButton } from '@/components/neon-button'
import { Panel } from '@/components/panel'
import { PixelTitle } from '@/components/pixel-title'
import { Screen } from '@/components/screen'
import Animated, { FlipInXUp } from 'react-native-reanimated'
import { ScoreSubmit } from '@/components/score-submit'
import { getDailyLevel } from '@/src/api/session'
import { markTrainingDone, recordBest, type BestUpdate } from '@/src/best'
import { buildShareText, scoreBreakdown } from '@/src/game/view'
import { getSettings, subscribeSettings } from '@/src/settings'
import { colors, fonts, scaledFont, sizes, space, type TextSize } from '@/src/theme'

const int = (v: string | string[] | undefined): number => {
  const n = Number(Array.isArray(v) ? v[0] : v)
  return Number.isFinite(n) ? n : 0
}

/** Compte de 0 à target en ~0,9 s (ralenti en fin) : le score « tombe » comme sur une borne d'arcade. */
function useCountUp(target: number, ms = 900): number {
  const [v, setV] = useState(0)
  useEffect(() => {
    const t0 = Date.now()
    const id = setInterval(() => {
      const k = Math.min((Date.now() - t0) / ms, 1)
      setV(Math.round(target * (1 - (1 - k) * (1 - k))))
      if (k >= 1) clearInterval(id)
    }, 33)
    return () => clearInterval(id)
  }, [target, ms])
  return v
}

/** Résultats : score animé, record personnel, détail, envoi signé, Rejouer / Classement / Partager. */
export default function ResultsScreen() {
  const router = useRouter()
  const p = useLocalSearchParams<{
    mode?: string
    date?: string
    victory?: string
    kills?: string
    energy?: string
    cockpit?: string
    score?: string
    waves?: string
    totalWaves?: string
    tip?: string
  }>()
  const victory = p.victory === '1'
  const tip = !victory && typeof p.tip === 'string' && p.tip ? p.tip : null
  const mode = p.mode === 'daily' ? 'daily' : 'training'
  const date = typeof p.date === 'string' && p.date ? p.date : null
  const b = useMemo(
    () => scoreBreakdown({ kills: int(p.kills), energy: int(p.energy), victory, cockpitPoints: int(p.cockpit) }),
    [p.kills, p.energy, p.cockpit, victory],
  )
  const shown = useCountUp(b.total)
  const [best, setBest] = useState<BestUpdate | null>(null)
  const [textSize, setTextSize] = useState(() => getSettings().textSize)
  useEffect(() => subscribeSettings((s) => setTextSize(s.textSize)), [])
  const smFont = { fontSize: scaledFont(sizes.font.sm, textSize) }
  const mdFont = { fontSize: scaledFont(sizes.font.md, textSize) }
  const recorded = useRef(false)
  useEffect(() => {
    if (recorded.current) return
    recorded.current = true
    if (mode === 'training') void markTrainingDone()
    void recordBest(mode, b.total).then(setBest)
  }, [mode, b.total])

  async function share() {
    const daily = getDailyLevel()
    const message = buildShareText({
      mode,
      date,
      score: b.total,
      kills: b.kills,
      victory,
      daily: daily && daily.date === date ? daily : null,
      record: best?.isNew,
    })
    try {
      await Share.share({ message })
    } catch {
      // partage annulé
    }
  }

  return (
    <Screen>
      <View style={styles.row}>
        <View style={styles.col}>
          <Animated.View entering={FlipInXUp.duration(sizes.ui3d.flipMs * 1.5)}>
            <PixelTitle size="xxl" color={victory ? 'accent' : 'danger'}>
              {victory ? 'VICTOIRE !' : 'DÉFAITE'}
            </PixelTitle>
          </Animated.View>
          <Text style={[styles.dim, smFont]}>
            {mode === 'daily' ? `Niveau du jour ${date ?? 'n/d'} (UTC)` : 'Entraînement'} · vagues {int(p.waves)}/
            {int(p.totalWaves)}
          </Text>
          {tip ? (
            <Text style={[styles.tip, mdFont]} accessibilityRole="text">
              💡 {tip}
            </Text>
          ) : null}
          <Text style={styles.total} accessibilityLabel={`Score ${b.total} points`} accessibilityLiveRegion="polite">
            {shown}
            <Text style={styles.unit}> PTS</Text>
          </Text>
          {best?.isNew ? (
            <Text style={styles.record} accessibilityRole="alert">
              ★ NOUVEAU RECORD ★
            </Text>
          ) : best && best.previous !== null ? (
            <Text style={[styles.dim, smFont]}>Meilleur score : {best.best} pts</Text>
          ) : null}
          <NeonButton
            title="REJOUER"
            pulse
            accessibilityLabel="Rejouer"
            onPress={() => router.replace({ pathname: '/game', params: { mode, run: String(Date.now()) } })}
          />
          <View style={styles.btnRow}>
            <NeonButton
              small
              variant="ghost"
              title="CLASSEMENT"
              style={styles.flex}
              onPress={() => router.push('/leaderboard')}
            />
            <NeonButton small variant="ghost" title="PARTAGER" style={styles.flex} onPress={() => void share()} />
            <NeonButton small variant="ghost" title="ACCUEIL" style={styles.flex} onPress={() => router.replace('/')} />
          </View>
        </View>
        <Panel title="DÉTAIL DU SCORE" tone="warn" style={styles.col}>
          <Line label={`Aliens éliminés (${b.kills} × 10)`} value={b.killPoints} textSize={textSize} />
          <Line label="Énergie restante" value={b.energy} textSize={textSize} />
          <Line label="Bonus victoire" value={b.victoryPoints} textSize={textSize} />
          <Line label="Points Cockpit" value={b.cockpitPoints} textSize={textSize} />
          <View style={styles.sep} />
          <Line label="Total" value={b.total} strong textSize={textSize} />
          <ScoreSubmit score={b.total} date={date} mode={mode} />
          <Disclaimer style={styles.disclaimer} />
          <CoinGeckoAttribution />
        </Panel>
      </View>
    </Screen>
  )
}

function Line({
  label,
  value,
  strong,
  textSize,
}: {
  label: string
  value: number
  strong?: boolean
  textSize: TextSize
}) {
  const mdFont = { fontSize: scaledFont(sizes.font.md, textSize) }
  return (
    <View style={styles.line} accessible accessibilityLabel={label + ' ' + value}>
      <Text style={[styles.txt, mdFont, strong && styles.strong]}>{label}</Text>
      <Text style={[styles.txt, mdFont, strong && styles.strong]}>{value}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.xl },
  col: { flex: 1, gap: space.md },
  flex: { flex: 1 },
  btnRow: { flexDirection: 'row', gap: space.sm },
  total: {
    color: colors.gold,
    fontFamily: fonts.pixel,
    fontSize: sizes.pixel.xxl,
    textShadowColor: colors.gold,
    textShadowRadius: sizes.glowRadius,
    textShadowOffset: { width: 0, height: 0 },
  },
  unit: { fontSize: sizes.pixel.md },
  record: { color: colors.magenta, fontFamily: fonts.pixel, fontSize: sizes.pixel.sm },
  txt: { color: colors.text, fontSize: sizes.font.md },
  strong: { fontWeight: '800', color: colors.gold },
  dim: { color: colors.textDim, fontSize: sizes.font.sm },
  tip: { color: colors.text, fontSize: sizes.font.md, fontWeight: '700' },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  sep: { height: 1, backgroundColor: colors.panelBorder },
  disclaimer: { marginTop: space.sm },
})
