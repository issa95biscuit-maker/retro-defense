import { createPicture } from '@shopify/react-native-skia'
import { useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native'
import {
  cockpitCountdown,
  cockpitResult,
  createCockpit,
  stepCockpit,
  tapCockpit,
  type CockpitResult,
  type CockpitState,
} from '@/src/game/cockpit'
import { CoinGeckoAttribution } from '@/components/legal'
import { colors, sizes } from '@/src/theme'
import { drawCockpit, type CockpitFx } from './drawCockpit'
import { playSfx } from '@/src/audio/sound'
import { haptic } from './haptics'
import { PictureCanvas, type PictureSink } from './PictureCanvas'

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
  const fx = useRef<CockpitFx>({ shotX: 0, shotY: 0, shotAt: -1e9 })
  const doneRef = useRef(onDone)
  const [hud, setHud] = useState<Hud | null>(null)
  const [intro, setIntro] = useState(true)
  const introRef = useRef(true)
  const endAtRef = useRef(-1)
  const skipEndRef = useRef(false)
  const countdown = hud ? cockpitCountdown(hud.left, hud.over) : null
  const lastCountRef = useRef<number | null>(null)

  useEffect(() => {
    doneRef.current = onDone
  }, [onDone])

  useEffect(() => {
    const t = setTimeout(() => {
      introRef.current = false
      setIntro(false)
    }, INTRO_MS)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    let raf = 0
    let last = -1
    let hudKey = ''
    let endAt = -1
    let finished = false
    const frame = () => {
      const now = performance.now()
      const dt = last < 0 ? 0 : Math.min(now - last, sizes.game.maxFrameMs)
      last = now
      const s = st.current
      const { w, h } = size.current
      if (s && w > 0) {
        const events = stepCockpit(s, dt)
        for (const e of events) {
          if (e.type === 'breach') haptic.breach()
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
    if (countdown !== null && countdown !== lastCountRef.current) playSfx('click')
    lastCountRef.current = countdown
  }, [countdown])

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
      fx.current.shotX = x
      fx.current.shotY = y
      fx.current.shotAt = performance.now()
      const events = tapCockpit(s, x / w, y / h)
      playSfx('shoot')
      for (const ev of events) {
        if (ev.type === 'hit' || ev.type === 'bossHit') {
          haptic.hit()
          playSfx('hit')
        } else if (ev.type === 'mothershipDown') {
          haptic.robotDestroyed()
          playSfx('kill')
        }
      }
    }
  }

  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={styles.fill} onLayout={onLayout} onTouchStart={onTouch}>
        <PictureCanvas sinkRef={sink} style={styles.fill} />
      </View>
      <View pointerEvents="none" style={styles.hud}>
        <Text style={styles.hudText}>COCKPIT</Text>
        <Text style={[styles.hudText, countdown !== null && { color: colors.danger }]}>
          {hud ? (hud.left / 10).toFixed(1) : '15.0'} s
        </Text>
        <Text style={[styles.hudText, { color: colors.accent }]}>+{hud?.points ?? 0} pts</Text>
        <Text style={[styles.hudText, { color: colors.danger }]}>-{hud?.penalty ?? 0} ⚡</Text>
      </View>
      {countdown !== null && !intro ? (
        <View pointerEvents="none" style={styles.center}>
          <Text key={countdown} style={styles.countdown}>
            {countdown}
          </Text>
        </View>
      ) : null}
      {intro ? (
        <View pointerEvents="none" style={styles.center}>
          <Text style={styles.big}>Touchez les aliens !</Text>
          <Text style={styles.sub}>
            +30 par alien · -10 d’énergie s’il vous atteint · défense en pause
            {boss ? `\nRug Mothership${bossLabel ? ' (' + bossLabel + ')' : ''} : 6 tirs, +150` : ''}
          </Text>
        </View>
      ) : null}
      {hud?.over ? (
        <View pointerEvents="none" style={[styles.center, styles.dim]}>
          <Text style={styles.big}>Cockpit terminé</Text>
          <Text style={styles.sub}>
            +{hud.points} pts · {hud.hits} touchés · -{hud.penalty} énergie
          </Text>
          <Text style={styles.hint}>Touchez pour continuer</Text>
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
    justifyContent: 'space-between',
  },
  hudText: { color: colors.text, fontSize: sizes.cockpit.hudFont, fontWeight: '800', letterSpacing: 1 },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: sizes.gap },
  dim: { backgroundColor: colors.overlay },
  big: { color: colors.accent, fontSize: sizes.font.xxl, fontWeight: '900', letterSpacing: 2 },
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
