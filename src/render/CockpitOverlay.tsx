import { createPicture } from '@shopify/react-native-skia'
import { useEffect, useRef, useState } from 'react'
import {
  AppState,
  BackHandler,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native'
import {
  COCKPIT_CONFIG,
  cockpitCountdown,
  cockpitPauseOnAppState,
  cockpitResult,
  cockpitTogglePause,
  createCockpit,
  stepCockpit,
  tapCockpit,
  type CockpitResult,
  type CockpitState,
} from '@/src/game/cockpit'
import { CoinGeckoAttribution } from '@/components/legal'
import { NeonButton } from '@/components/neon-button'
import { PixelTitle } from '@/components/pixel-title'
import { getSettings, subscribeSettings } from '@/src/settings'
import { colors, fonts, scaledFont, sizes, space, themeColor } from '@/src/theme'
import { createCockpitFx, recordCockpitBreach, recordCockpitHit, recordCockpitShot, type CockpitFx } from './cockpitFx'
import {
  cockpitStats,
  cockpitSummaryBadge,
  cockpitTimeProgress,
  type CockpitHudData,
} from './cockpitHud'
import { drawCockpit } from './drawCockpit'
import { playSfx } from '@/src/audio/sound'
import { haptic } from './haptics'
import { PictureCanvas, type PictureSink } from './PictureCanvas'

const END_HOLD_MS = 1600
const INTRO_MS = 1800
/** Après la fin, un toucher passe le résumé, mais pas avant ce délai (évite de le sauter en tapant encore). */
const END_SKIP_AFTER_MS = 500

const DEFAULT_HUD: CockpitHudData = {
  left: COCKPIT_CONFIG.durationSec * 10,
  points: 0,
  hits: 0,
  misses: 0,
  bossHits: 0,
  penalty: 0,
  over: false,
}

/**
 * Mode Cockpit (1re personne, 15 s) en surimpression de l'écran de jeu. Touchez les aliens :
 * +30 par alien, -10 d'énergie quand un alien atteint l'écran. À la fin, onDone(résultat) est appelé
 * une seule fois et l'écran de jeu applique le résultat (applyCockpitResult).
 */
export function CockpitOverlay({
  seed,
  waves,
  boss,
  bossLabel,
  onDone,
}: {
  seed: number
  waves: number
  boss: boolean
  bossLabel: string | null
  onDone: (r: CockpitResult) => void
}) {
  const sink = useRef<PictureSink | null>(null)
  const st = useRef<CockpitState | null>(null)
  const size = useRef({ w: 0, h: 0 })
  const fx = useRef<CockpitFx>(createCockpitFx())
  const doneRef = useRef(onDone)
  const [hud, setHud] = useState<CockpitHudData | null>(null)
  const [intro, setIntro] = useState(true)
  const [paused, setPaused] = useState(false)
  const [a11y, setA11y] = useState(() => {
    const s = getSettings()
    return { cb: s.colorblind, textSize: s.textSize }
  })
  const introRef = useRef(true)
  const pausedRef = useRef(false)
  const endAtRef = useRef(-1)
  const skipEndRef = useRef(false)
  const viewHud = hud ?? DEFAULT_HUD
  const countdown = hud ? cockpitCountdown(hud.left, hud.over) : null
  const lastCountRef = useRef<number | null>(null)

  const dangerCol = themeColor('danger', a11y.cb)
  const accentCol = themeColor('accent', a11y.cb)
  const bossCol = themeColor('boss', a11y.cb)
  const hudFont = { fontSize: scaledFont(sizes.cockpit.hudFont, a11y.textSize) }
  const subFont = { fontSize: scaledFont(sizes.font.md, a11y.textSize) }
  const hintFont = { fontSize: scaledFont(sizes.font.sm, a11y.textSize) }
  const statValFont = { fontSize: scaledFont(sizes.font.md, a11y.textSize) }

  const progressPct = Math.round(cockpitTimeProgress(viewHud.left) * 100)
  const barCol = countdown !== null ? dangerCol : boss ? bossCol : accentCol
  const endBadge = viewHud.over ? cockpitSummaryBadge(viewHud, boss) : null
  const pauseTiles = paused && !viewHud.over ? cockpitStats(viewHud, 'pause') : null
  const endTiles = viewHud.over ? cockpitStats(viewHud, 'end') : null

  useEffect(() => {
    doneRef.current = onDone
  }, [onDone])

  useEffect(() => subscribeSettings((s) => setA11y({ cb: s.colorblind, textSize: s.textSize })), [])

  useEffect(() => {
    const t = setTimeout(() => {
      introRef.current = false
      setIntro(false)
    }, INTRO_MS)
    return () => clearTimeout(t)
  }, [])

  // mise en pause automatique si l'appli passe en arrière-plan pendant le Cockpit
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      const next = cockpitPauseOnAppState(nextState, pausedRef.current, Boolean(st.current?.over))
      if (next !== pausedRef.current) {
        pausedRef.current = next
        setPaused(next)
      }
    })
    return () => sub.remove()
  }, [])

  // bouton Retour Android : pause / reprise du Cockpit
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const next = cockpitTogglePause(pausedRef.current, Boolean(st.current?.over))
      if (next !== pausedRef.current) {
        pausedRef.current = next
        setPaused(next)
      }
      return true
    })
    return () => sub.remove()
  }, [])

  useEffect(() => {
    let raf = 0
    let last = -1
    let hudKey = ''
    let endAt = -1
    let finished = false
    const frame = () => {
      const now = performance.now()
      if (pausedRef.current) {
        last = -1
        if (!finished) raf = requestAnimationFrame(frame)
        return
      }
      const dt = last < 0 ? 0 : Math.min(now - last, sizes.game.maxFrameMs)
      last = now
      const s = st.current
      const { w, h } = size.current
      if (s && w > 0) {
        const events = stepCockpit(s, dt)
        for (const e of events) {
          if (e.type === 'breach') {
            haptic.breach()
            recordCockpitBreach(fx.current, e.penalty, now)
          } else if (e.type === 'end') {
            endAt = now
            endAtRef.current = now
            haptic.victory()
          }
        }
        if (endAt >= 0 && !finished && (now - endAt > END_HOLD_MS || skipEndRef.current)) {
          finished = true
          doneRef.current(cockpitResult(s))
        }
        const sk = sink.current
        if (sk) sk(createPicture((c) => drawCockpit(c, s, w, h, now, fx.current), { width: w, height: h }))
        const left = Math.max(Math.ceil(((s.durationTicks - s.tick) / 60) * 10), 0)
        const key =
          left +
          '|' +
          s.points +
          '|' +
          s.hits +
          '|' +
          s.misses +
          '|' +
          s.bossHits +
          '|' +
          s.energyPenalty +
          '|' +
          s.over
        if (key !== hudKey) {
          hudKey = key
          setHud({
            left,
            points: s.points,
            hits: s.hits,
            misses: s.misses,
            bossHits: s.bossHits,
            penalty: s.energyPenalty,
            over: s.over,
          })
        }
      }
      if (!finished) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  // Petit « clic » discret à chaque chiffre du compte à rebours (son seul, aucun effet sur le score).
  useEffect(() => {
    if (!paused && countdown !== null && countdown !== lastCountRef.current) playSfx('click')
    lastCountRef.current = countdown
  }, [countdown, paused])

  function togglePause() {
    const next = cockpitTogglePause(pausedRef.current, Boolean(st.current?.over))
    pausedRef.current = next
    setPaused(next)
  }

  function resume() {
    pausedRef.current = false
    setPaused(false)
  }

  function onLayout(e: LayoutChangeEvent) {
    const { width, height } = e.nativeEvent.layout
    size.current = { w: width, h: height }
    if (!st.current && width > 0 && height > 0) {
      st.current = createCockpit(seed, { level: { waves, boss }, mothership: boss, aspect: width / height })
    } else if (st.current && height > 0) {
      st.current.aspect = width / height
    }
  }

  function onTouch(e: GestureResponderEvent) {
    if (pausedRef.current) return
    const s = st.current
    const { w, h } = size.current
    if (!s || w <= 0 || h <= 0) return
    // Premier toucher : l'intro disparaît tout de suite (le tir compte comme avant).
    if (introRef.current) {
      introRef.current = false
      setIntro(false)
    }
    if (s.over) {
      if (endAtRef.current >= 0 && performance.now() - endAtRef.current > END_SKIP_AFTER_MS) skipEndRef.current = true
      return
    }
    const touches = e.nativeEvent.changedTouches?.length ? e.nativeEvent.changedTouches : [e.nativeEvent]
    for (const t of touches) {
      const x = t.locationX
      const y = t.locationY
      const now = performance.now()
      recordCockpitShot(fx.current, x, y, now)
      const events = tapCockpit(s, x / w, y / h)
      playSfx('shoot')
      for (const ev of events) {
        if (ev.type === 'hit') {
          haptic.hit()
          playSfx('hit')
          recordCockpitHit(fx.current, x, y, '+' + ev.points, 'accent', false, now)
        } else if (ev.type === 'bossHit') {
          haptic.hit()
          playSfx('hit')
          if (ev.hpLeft > 0) recordCockpitHit(fx.current, x, y, '+' + ev.points, 'boss', false, now)
        } else if (ev.type === 'mothershipDown') {
          haptic.robotDestroyed()
          playSfx('kill')
          recordCockpitHit(fx.current, x, y, 'BOSS +' + ev.points, 'boss', true, now)
        }
      }
    }
  }

  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={styles.fill} onLayout={onLayout} onTouchStart={onTouch}>
        <PictureCanvas sinkRef={sink} style={styles.fill} />
      </View>

      <View pointerEvents="box-none" style={styles.hudWrap}>
        <View style={styles.hudBar}>
          <View style={styles.hudRow}>
            <View style={[styles.tagPill, { borderColor: boss ? bossCol : accentCol }]}>
              <View style={[styles.tagDot, { backgroundColor: boss ? bossCol : accentCol }]} />
              <Text style={styles.tagText}>COCKPIT</Text>
            </View>
            <Text style={[styles.hudText, hudFont, countdown !== null && { color: dangerCol }]}>
              {(viewHud.left / 10).toFixed(1)} s
            </Text>
            <Text style={[styles.hudText, hudFont, { color: accentCol }]}>+{viewHud.points} pts</Text>
            <Text style={[styles.hudText, hudFont, styles.hudHits]}>{viewHud.hits} touchés</Text>
            <Text style={[styles.hudText, hudFont, { color: viewHud.penalty > 0 ? dangerCol : colors.textDim }]}>
              -{viewHud.penalty} ⚡
            </Text>
            {!viewHud.over && !paused ? (
              <NeonButton small variant="ghost" title="⏸" accessibilityLabel="Mettre le Cockpit en pause" onPress={togglePause} />
            ) : null}
          </View>
          <View style={styles.hudProgressTrack}>
            <View style={[styles.hudProgressFill, { width: `${progressPct}%`, backgroundColor: barCol }]} />
          </View>
        </View>
      </View>

      {countdown !== null && !intro && !paused ? (
        <View pointerEvents="none" style={styles.center}>
          <Text key={countdown} style={[styles.countdown, { color: dangerCol }]}>
            {countdown}
          </Text>
        </View>
      ) : null}

      {intro && !paused ? (
        <View pointerEvents="none" style={styles.center}>
          <View style={[styles.card, { borderColor: boss ? bossCol : accentCol }]}>
            <PixelTitle size="lg" color={boss ? 'warn' : 'accent'}>
              COCKPIT
            </PixelTitle>
            <Text style={[styles.cardSubtitle, subFont]}>Touchez les aliens !</Text>
            <View style={styles.pillRow}>
              <View style={[styles.infoPill, { borderColor: accentCol }]}>
                <Text style={[styles.infoPillText, hintFont, { color: accentCol }]}>
                  +{COCKPIT_CONFIG.hitPoints} pts / alien
                </Text>
              </View>
              <View style={[styles.infoPill, { borderColor: dangerCol }]}>
                <Text style={[styles.infoPillText, hintFont, { color: dangerCol }]}>
                  -{COCKPIT_CONFIG.breachPenalty} ⚡ / brèche
                </Text>
              </View>
              <View style={styles.infoPill}>
                <Text style={[styles.infoPillText, hintFont]}>Défense en pause</Text>
              </View>
            </View>
            {boss ? (
              <View style={[styles.bossPill, { borderColor: bossCol }]}>
                <Text style={[styles.bossPillText, hintFont, { color: bossCol }]}>
                  BOSS · Rug Mothership{bossLabel ? ` (${bossLabel})` : ''} · {COCKPIT_CONFIG.mothership.hp} tirs · +
                  {COCKPIT_CONFIG.mothership.killBonus}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}

      {pauseTiles ? (
        <View style={[styles.center, styles.dim]} accessibilityViewIsModal>
          <View style={styles.card}>
            <PixelTitle size="lg" color="accent">
              PAUSE COCKPIT
            </PixelTitle>
            <View style={styles.statsWrap}>
              <View style={styles.statsRow}>
                {pauseTiles.map((s) => {
                  const tone = themeColor(s.tone, a11y.cb)
                  return (
                    <View key={s.id} style={[styles.statTile, { borderTopColor: tone }]}>
                      <Text style={styles.statLabel} numberOfLines={1}>
                        {s.label}
                      </Text>
                      <Text style={[styles.statValue, statValFont, { color: tone }]} numberOfLines={1}>
                        {s.value}
                      </Text>
                    </View>
                  )
                })}
              </View>
              <View style={styles.cardProgressTrack}>
                <View style={[styles.cardProgressFill, { width: `${progressPct}%`, backgroundColor: barCol }]} />
              </View>
            </View>
            <NeonButton title="Reprendre" accessibilityLabel="Reprendre le mode Cockpit" onPress={resume} />
          </View>
        </View>
      ) : null}

      {endTiles ? (
        <View pointerEvents="none" style={[styles.center, styles.dim]}>
          <View style={[styles.card, { borderColor: endBadge ? themeColor(endBadge.tone, a11y.cb) : accentCol }]}>
            {endBadge ? (
              <View style={[styles.badge, { borderColor: themeColor(endBadge.tone, a11y.cb) }]}>
                <Text style={[styles.badgeText, { color: themeColor(endBadge.tone, a11y.cb) }]}>{endBadge.text}</Text>
              </View>
            ) : null}
            <PixelTitle size="lg" color={endBadge?.tone === 'boss' ? 'warn' : 'accent'}>
              COCKPIT TERMINÉ
            </PixelTitle>
            <View style={styles.statsRow}>
              {endTiles.map((s) => {
                const tone = themeColor(s.tone, a11y.cb)
                return (
                  <View key={s.id} style={[styles.statTile, { borderTopColor: tone }]}>
                    <Text style={styles.statLabel} numberOfLines={1}>
                      {s.label}
                    </Text>
                    <Text style={[styles.statValue, statValFont, { color: tone }]} numberOfLines={1}>
                      {s.value}
                    </Text>
                  </View>
                )
              })}
            </View>
            <View style={styles.hintPill}>
              <Text style={[styles.hint, hintFont]}>Touchez pour continuer</Text>
            </View>
          </View>
        </View>
      ) : null}

      <View pointerEvents="box-none" style={styles.attr}>
        <CoinGeckoAttribution />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.cockpitSky },
  hudWrap: {
    position: 'absolute',
    top: sizes.pad,
    left: sizes.pad * 2,
    right: sizes.pad * 2,
  },
  hudBar: {
    backgroundColor: 'rgba(21, 15, 43, 0.86)',
    borderWidth: sizes.border,
    borderColor: colors.panelBorder,
    borderRadius: sizes.radius,
    overflow: 'hidden',
  },
  hudRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    gap: space.sm,
  },
  hudProgressTrack: {
    height: 3,
    backgroundColor: colors.hpBack,
  },
  hudProgressFill: {
    height: '100%',
  },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderWidth: 1,
    borderRadius: sizes.radius / 2,
    backgroundColor: colors.bg,
  },
  tagDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  tagText: {
    color: colors.text,
    fontFamily: fonts.pixel,
    fontSize: sizes.pixel.xs,
    letterSpacing: 1,
  },
  hudText: { color: colors.text, fontSize: sizes.cockpit.hudFont, fontWeight: '800', letterSpacing: 1 },
  hudHits: { color: colors.text },
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    gap: sizes.gap,
  },
  dim: { backgroundColor: colors.overlay },
  card: {
    width: '90%',
    maxWidth: 520,
    backgroundColor: 'rgba(21, 15, 43, 0.94)',
    borderWidth: sizes.border,
    borderTopWidth: sizes.border * 2,
    borderColor: colors.panelBorder,
    borderRadius: sizes.radius,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    alignItems: 'center',
    gap: space.sm,
  },
  cardSubtitle: { color: colors.text, fontWeight: '800', textAlign: 'center', letterSpacing: 0.5 },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.xs,
  },
  infoPill: {
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: sizes.radius / 2,
    backgroundColor: colors.bg,
  },
  infoPillText: { color: colors.text, fontWeight: '700' },
  bossPill: {
    paddingHorizontal: space.md,
    paddingVertical: 5,
    borderWidth: 1,
    borderRadius: sizes.radius / 2,
    backgroundColor: colors.bg,
  },
  bossPillText: { fontWeight: '800', textAlign: 'center' },
  badge: {
    paddingHorizontal: space.md,
    paddingVertical: 3,
    borderWidth: 1,
    borderRadius: sizes.radius / 2,
    backgroundColor: colors.bg,
  },
  badgeText: {
    fontFamily: fonts.pixel,
    fontSize: sizes.pixel.xs,
    letterSpacing: 1.5,
  },
  statsWrap: {
    width: '100%',
    gap: space.xs,
  },
  statsRow: {
    width: '100%',
    flexDirection: 'row',
    gap: space.xs,
  },
  statTile: {
    flex: 1,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderTopWidth: 3,
    borderRadius: sizes.radius / 2,
    paddingVertical: space.xs,
    paddingHorizontal: space.xs,
    alignItems: 'center',
    gap: 2,
  },
  statLabel: {
    color: colors.textDim,
    fontFamily: fonts.pixel,
    fontSize: 8,
    letterSpacing: 0.8,
  },
  statValue: {
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  cardProgressTrack: {
    width: '100%',
    height: 4,
    backgroundColor: colors.hpBack,
    borderRadius: 2,
    overflow: 'hidden',
  },
  cardProgressFill: {
    height: '100%',
  },
  countdown: {
    color: colors.danger,
    fontSize: sizes.cockpit.countdownFont,
    fontWeight: '900',
    opacity: sizes.cockpit.countdownOpacity,
  },
  hintPill: {
    paddingHorizontal: space.md,
    paddingVertical: 4,
    borderRadius: sizes.radius / 2,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.panelBorder,
  },
  hint: { color: colors.textDim, fontSize: sizes.font.sm, fontWeight: '700' },
  attr: { position: 'absolute', bottom: sizes.pad, right: sizes.pad * 2 },
})
