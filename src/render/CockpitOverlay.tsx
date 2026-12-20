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
import { getSettings, subscribeSettings } from '@/src/settings'
import { colors, fonts, scaledFont, sizes, themeColor } from '@/src/theme'
import { createCockpitFx, recordCockpitBreach, recordCockpitHit, recordCockpitShot, type CockpitFx } from './cockpitFx'
import { drawCockpit } from './drawCockpit'
import { playSfx } from '@/src/audio/sound'
import { haptic } from './haptics'
import { PictureCanvas, type PictureSink } from './PictureCanvas'
import { pointerXY } from './pointer'

const END_HOLD_MS = 1600
const INTRO_MS = 1800
/** Après la fin, un toucher passe le résumé, mais pas avant ce délai (évite de le sauter en tapant encore). */
const END_SKIP_AFTER_MS = 500

interface Hud {
  left: number // dixièmes de seconde
  points: number
  hits: number
  penalty: number
  over: boolean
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
  const [hud, setHud] = useState<Hud | null>(null)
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
  const countdown = hud ? cockpitCountdown(hud.left, hud.over) : null
  const lastCountRef = useRef<number | null>(null)

  const dangerCol = themeColor('danger', a11y.cb)
  const accentCol = themeColor('accent', a11y.cb)
  const hudFont = { fontSize: scaledFont(sizes.cockpit.hudFont, a11y.textSize) }
  const subFont = { fontSize: scaledFont(sizes.font.md, a11y.textSize) }
  const hintFont = { fontSize: scaledFont(sizes.font.sm, a11y.textSize) }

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
          }
          else if (e.type === 'end') {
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
        const key = left + '|' + s.points + '|' + s.hits + '|' + s.energyPenalty + '|' + s.over
        if (key !== hudKey) {
          hudKey = key
          setHud({ left, points: s.points, hits: s.hits, penalty: s.energyPenalty, over: s.over })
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
      const p = pointerXY(t)
      if (!p) continue
      const x = p.x
      const y = p.y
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
      <View pointerEvents="box-none" style={styles.hud}>
        <Text style={[styles.hudText, hudFont]}>COCKPIT</Text>
        <Text style={[styles.hudText, hudFont, countdown !== null && { color: dangerCol }]}>
          {hud ? (hud.left / 10).toFixed(1) : '15.0'} s
        </Text>
        <Text style={[styles.hudText, hudFont, { color: accentCol }]}>+{hud?.points ?? 0} pts</Text>
        <Text style={[styles.hudText, hudFont, { color: dangerCol }]}>-{hud?.penalty ?? 0} ⚡</Text>
        {!hud?.over && !paused ? (
          <NeonButton small variant="ghost" title="⏸" accessibilityLabel="Mettre le Cockpit en pause" onPress={togglePause} />
        ) : null}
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
          <Text style={[styles.big, { color: accentCol }]}>Touchez les aliens !</Text>
          <Text style={[styles.sub, subFont]}>
            +30 par alien · -10 d’énergie s’il vous atteint · défense en pause
            {boss ? `\nRug Mothership${bossLabel ? ' (' + bossLabel + ')' : ''} : 6 tirs, +150` : ''}
          </Text>
        </View>
      ) : null}
      {paused && !hud?.over ? (
        <View style={[styles.center, styles.dim]}>
          <Text style={styles.pauseTitle}>PAUSE COCKPIT</Text>
          <Text style={[styles.sub, subFont]}>Il reste {hud ? (hud.left / 10).toFixed(1) : '15.0'} s</Text>
          <NeonButton title="Reprendre" onPress={resume} />
        </View>
      ) : null}
      {hud?.over ? (
        <View pointerEvents="none" style={[styles.center, styles.dim]}>
          <Text style={[styles.big, { color: accentCol }]}>Cockpit terminé</Text>
          <Text style={[styles.sub, subFont]}>
            +{hud.points} pts · {hud.hits} touchés · -{hud.penalty} énergie
          </Text>
          <Text style={[styles.hint, hintFont]}>Touchez pour continuer</Text>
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
  hud: {
    position: 'absolute',
    top: sizes.pad,
    left: sizes.pad * 2,
    right: sizes.pad * 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hudText: { color: colors.text, fontSize: sizes.cockpit.hudFont, fontWeight: '800', letterSpacing: 1 },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: sizes.gap },
  dim: { backgroundColor: colors.overlay },
  big: { color: colors.accent, fontSize: sizes.font.xxl, fontWeight: '900', letterSpacing: 2 },
  pauseTitle: {
    color: colors.text,
    fontFamily: fonts.pixel,
    fontSize: sizes.pixel.xl,
    letterSpacing: 2,
    textAlign: 'center',
  },
  countdown: {
    color: colors.danger,
    fontSize: sizes.cockpit.countdownFont,
    fontWeight: '900',
    opacity: sizes.cockpit.countdownOpacity,
  },
  hint: { color: colors.textDim, fontSize: sizes.font.sm },
  sub: { color: colors.text, fontSize: sizes.font.md, textAlign: 'center' },
  attr: { position: 'absolute', bottom: sizes.pad, right: sizes.pad * 2 },
})
