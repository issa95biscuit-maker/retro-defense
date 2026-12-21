import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Share, StyleSheet, Text, View } from 'react-native'
import Animated, { FadeInDown, FlipInXUp, ZoomIn } from 'react-native-reanimated'
import { CoinGeckoAttribution, Disclaimer } from '@/components/legal'
import { NeonButton } from '@/components/neon-button'
import { Panel } from '@/components/panel'
import { PixelTitle } from '@/components/pixel-title'
import { Screen } from '@/components/screen'
import { ScoreSubmit } from '@/components/score-submit'
import { getDailyLevel } from '@/src/api/session'
import { markTrainingDone, recordBest, type BestUpdate } from '@/src/best'
import { resultWaveRatio } from '@/src/game/hud'
import { breakdownRatio, buildShareText, recordSummary, resultRank, scoreBreakdown } from '@/src/game/view'
import { getSettings, subscribeSettings } from '@/src/settings'
import { colors, fonts, scaledFont, sizes, space, themeColor, type TextSize } from '@/src/theme'

const int = (v: string | string[] | undefined): number => {
  const n = Number(Array.isArray(v) ? v[0] : v)
  return Number.isFinite(n) ? n : 0
}

/** Compte de 0 à target en ~0,9 s (ralenti en fin) : le score « tombe » comme sur une borne d'arcade. */
function useCountUp(target: number, ms = sizes.results.countUpMs): number {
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

/** Résultats : score animé, rang arcade, record personnel, détail illustré, envoi signé, Rejouer / Classement / Partager. */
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
  const waves = int(p.waves)
  const totalWaves = int(p.totalWaves)
  const tip = !victory && typeof p.tip === 'string' && p.tip ? p.tip : null
  const mode = p.mode === 'daily' ? 'daily' : 'training'
  const date = typeof p.date === 'string' && p.date ? p.date : null
  const b = useMemo(
    () => scoreBreakdown({ kills: int(p.kills), energy: int(p.energy), victory, cockpitPoints: int(p.cockpit) }),
    [p.kills, p.energy, p.cockpit, victory],
  )
  const rank = useMemo(
    () => resultRank({ victory, score: b.total, waves, totalWaves }),
    [victory, b.total, waves, totalWaves],
  )
  const shown = useCountUp(b.total)
  const [best, setBest] = useState<BestUpdate | null>(null)
  const [settings, setSettings] = useState(() => getSettings())
  useEffect(() => subscribeSettings(setSettings), [])
  const { textSize, colorblind, quality } = settings
  const animate = quality === 'high'
  const smFont = { fontSize: scaledFont(sizes.font.sm, textSize) }
  const mdFont = { fontSize: scaledFont(sizes.font.md, textSize) }
  const recorded = useRef(false)
  useEffect(() => {
    if (recorded.current) return
    recorded.current = true
    if (mode === 'training') void markTrainingDone()
    void recordBest(mode, b.total).then(setBest)
  }, [mode, b.total])

  const rec = useMemo(() => recordSummary(best, b.total), [best, b.total])
  const titleTone = victory ? 'accent' : 'danger'
  const titleColor = themeColor(titleTone, colorblind)
  const rankColor = themeColor(rank.tone, colorblind)
  const recordColor = themeColor('magenta', colorblind)
  const warnColor = themeColor('warn', colorblind)
  const wavePct = Math.round(resultWaveRatio(waves, totalWaves) * 100)

  const breakdownRows = useMemo(
    () => [
      { label: `Aliens éliminés (${b.kills} × 10)`, value: b.killPoints, color: themeColor('accent', colorblind) },
      { label: 'Énergie restante', value: b.energy, color: themeColor('gold', colorblind) },
      { label: 'Bonus victoire', value: b.victoryPoints, color: themeColor('up', colorblind) },
      { label: 'Points Cockpit', value: b.cockpitPoints, color: themeColor('magenta', colorblind) },
    ],
    [b.kills, b.killPoints, b.energy, b.victoryPoints, b.cockpitPoints, colorblind],
  )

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
            <PixelTitle
              size="xxl"
              color={titleTone}
              style={{ color: titleColor, textShadowColor: titleColor }}
            >
              {victory ? 'VICTOIRE !' : 'DÉFAITE'}
            </PixelTitle>
          </Animated.View>

          <View style={styles.metaBlock}>
            <View style={styles.metaRow}>
              <View style={[styles.modePill, { borderColor: titleColor }]}>
                <Text style={[styles.modePillText, { color: titleColor }]}>
                  {victory ? '★' : '✕'} {mode === 'daily' ? `JOUR ${date ?? 'n/d'} (UTC)` : 'ENTRAÎNEMENT'}
                </Text>
              </View>
              <View style={styles.wavePill}>
                <Text style={[styles.wavePillText, smFont]}>
                  Vagues {waves}/{totalWaves}
                </Text>
              </View>
            </View>
            <View style={styles.waveTrack}>
              <View style={[styles.waveFill, { width: `${wavePct}%`, backgroundColor: titleColor }]} />
            </View>
          </View>

          <View style={[styles.scoreCard, { borderLeftColor: titleColor }]}>
            <View style={styles.scoreTop}>
              <Text style={styles.scoreLabel}>SCORE FINAL</Text>
              <Animated.View
                entering={
                  animate
                    ? ZoomIn.delay(sizes.results.rankDelayMs).duration(sizes.results.rankAnimMs)
                    : undefined
                }
                style={[styles.rankBadge, { borderColor: rankColor }]}
                accessible
                accessibilityLabel={`Rang ${rank.grade}, ${rank.label}`}
              >
                <Text style={[styles.rankText, { color: rankColor }]}>
                  {rank.symbol} RANG {rank.grade} · {rank.label}
                </Text>
                <Text style={[styles.rankStars, { color: rankColor }]}>{rank.stars}</Text>
              </Animated.View>
            </View>
            <Text style={styles.total} accessibilityLabel={`Score ${b.total} points`} accessibilityLiveRegion="polite">
              {shown}
              <Text style={styles.unit}> PTS</Text>
            </Text>
            {rec?.kind === 'new' ? (
              <Animated.View
                entering={
                  animate
                    ? ZoomIn.delay(sizes.results.recordDelayMs).duration(sizes.results.recordAnimMs)
                    : undefined
                }
                style={[styles.recordBadge, { borderColor: recordColor }]}
              >
                <Text style={[styles.record, { color: recordColor }]} accessibilityRole="alert">
                  {rec.text}
                </Text>
              </Animated.View>
            ) : rec?.kind === 'best' ? (
              <Text style={[styles.dim, smFont]}>{rec.text}</Text>
            ) : null}
          </View>

          {tip ? (
            <View style={[styles.tipCard, { borderLeftColor: warnColor }]}>
              <Text style={[styles.tip, mdFont]} accessibilityRole="text">
                💡 {tip}
              </Text>
            </View>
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
          {breakdownRows.map((row, idx) => (
            <Line
              key={row.label}
              label={row.label}
              value={row.value}
              ratio={breakdownRatio(row.value, b.total)}
              barColor={row.color}
              delayMs={animate ? idx * sizes.results.lineStaggerMs : 0}
              animate={animate}
              textSize={textSize}
            />
          ))}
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
  ratio,
  barColor,
  delayMs = 0,
  animate = false,
  textSize,
}: {
  label: string
  value: number
  strong?: boolean
  ratio?: number
  barColor?: string
  delayMs?: number
  animate?: boolean
  textSize: TextSize
}) {
  const mdFont = { fontSize: scaledFont(sizes.font.md, textSize) }
  const pct = ratio && ratio > 0 ? Math.max(4, Math.round(ratio * 100)) : 0
  const body = (
    <View style={styles.lineWrap} accessible accessibilityLabel={label + ' ' + value}>
      <View style={styles.line}>
        <View style={styles.lineLabelRow}>
          {barColor ? <View style={[styles.swatch, { backgroundColor: barColor }]} /> : null}
          <Text style={[styles.txt, mdFont, strong && styles.strong]}>{label}</Text>
        </View>
        <Text style={[styles.txt, mdFont, strong && styles.strong]}>{value}</Text>
      </View>
      {barColor ? (
        <View style={styles.barTrack}>
          {pct > 0 ? <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: barColor }]} /> : null}
        </View>
      ) : null}
    </View>
  )
  if (!animate) return body
  return (
    <Animated.View entering={FadeInDown.delay(delayMs).duration(sizes.results.lineAnimMs)}>
      {body}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.xl },
  col: { flex: 1, gap: space.md },
  metaBlock: { gap: space.xs },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm },
  modePill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    backgroundColor: colors.panel,
  },
  modePillText: { fontFamily: fonts.pixel, fontSize: sizes.pixel.xs, letterSpacing: 1 },
  wavePill: {
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: 999,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    backgroundColor: colors.panel,
  },
  wavePillText: { color: colors.textDim, fontWeight: '700' },
  waveTrack: {
    height: 3,
    borderRadius: 3,
    backgroundColor: colors.panelBorder,
    overflow: 'hidden',
  },
  waveFill: { height: 3, borderRadius: 3 },
  scoreCard: {
    backgroundColor: colors.panel,
    borderWidth: sizes.border,
    borderColor: colors.panelBorder,
    borderLeftWidth: sizes.border * 2,
    borderRadius: sizes.radius,
    padding: space.md,
    gap: space.sm,
  },
  scoreTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  scoreLabel: {
    color: colors.textDim,
    fontFamily: fonts.pixel,
    fontSize: sizes.pixel.xs,
    letterSpacing: 1,
  },
  flex: { flex: 1 },
  btnRow: { flexDirection: 'row', gap: space.sm },
  rankBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderWidth: sizes.border,
    borderRadius: sizes.radius,
    backgroundColor: colors.bg,
  },
  rankText: { fontFamily: fonts.pixel, fontSize: sizes.pixel.xs, letterSpacing: 1 },
  rankStars: { fontSize: sizes.font.sm, fontWeight: '800', letterSpacing: 1 },
  total: {
    color: colors.gold,
    fontFamily: fonts.pixel,
    fontSize: sizes.pixel.xxl,
    textShadowColor: colors.gold,
    textShadowRadius: sizes.glowRadius,
    textShadowOffset: { width: 0, height: 0 },
  },
  unit: { fontSize: sizes.pixel.md },
  recordBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderWidth: sizes.border,
    borderRadius: sizes.radius,
    backgroundColor: colors.bg,
  },
  record: { color: colors.magenta, fontFamily: fonts.pixel, fontSize: sizes.pixel.sm },
  tipCard: {
    backgroundColor: colors.selectedBg,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderLeftWidth: 3,
    borderRadius: sizes.radius,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  txt: { color: colors.text, fontSize: sizes.font.md },
  strong: { fontWeight: '800', color: colors.gold },
  dim: { color: colors.textDim, fontSize: sizes.font.sm },
  tip: { color: colors.text, fontSize: sizes.font.md, fontWeight: '700' },
  lineWrap: { gap: space.xs },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  lineLabelRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1 },
  swatch: { width: 8, height: 8, borderRadius: 2 },
  barTrack: {
    height: sizes.results.barHeight,
    borderRadius: sizes.results.barHeight,
    backgroundColor: colors.panelBorder,
    overflow: 'hidden',
  },
  barFill: {
    height: sizes.results.barHeight,
    borderRadius: sizes.results.barHeight,
  },
  sep: { height: 1, backgroundColor: colors.panelBorder },
  disclaimer: { marginTop: space.sm },
})
