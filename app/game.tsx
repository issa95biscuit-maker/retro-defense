import { createPicture } from '@shopify/react-native-skia'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Animated,
  AppState,
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CoinGeckoAttribution } from '@/components/legal'
import { GameTopBar } from '@/components/game-top-bar'
import { NeonButton } from '@/components/neon-button'
import { PaletteItem } from '@/components/palette-item'
import { PauseOverlay } from '@/components/pause-overlay'
import { StateView } from '@/components/state-view'
import { WaveBanner, type BannerData } from '@/components/wave-banner'
import { fetchDailyLevel } from '@/src/api/proxy'
import { getDailyLevel, setDailyLevel } from '@/src/api/session'
import { applyCockpitResult, type CockpitResult } from '@/src/game/cockpit'
import { GAME_CONFIG } from '@/src/game/config'
import { createGame, placeRobot, recycleRobot, robotAt, setPaused, setSpeed, step } from '@/src/game/engine'
import { fromDailyLevel } from '@/src/game/fromDailyLevel'
import { energyDeficit, hudKeyFor, newlyReady, readyRobots, snapshot, waveCleared, type Hud } from '@/src/game/hud'
import type { DailyLevel } from '@/src/game/level-types'
import { TRAINING_LEVEL } from '@/src/game/levels'
import type { GameEvent, GameState, RobotType } from '@/src/game/types'
import {
  boardA11yLabel,
  defeatTip,
  actionFailureText,
  cockpitAvailable,
  dateSeed,
  levelLabels,
  newAlienDamageSteps,
  newLaserLocks,
  placementHint,
  dominantWaveAlien,
  waveBannerMeta,
  toastStyle,
  type ToastTone,
  type LevelLabels,
  type TokenLabel,
} from '@/src/game/view'
import { CockpitOverlay } from '@/src/render/CockpitOverlay'
import { drawGame } from '@/src/render/drawGame'
import {
  cancelCellPress,
  cancelRecycleHold,
  registerCellDenied,
  registerKill,
  registerPlaced,
  registerRecycled,
  registerVictory,
  resetFx,
  setFxQuality,
  spawnParticles,
  spawnPopup,
  spawnRing,
  startCellPress,
  startRecycleHold,
  streak,
  triggerBossSpawn,
  triggerShake,
  triggerWaveClear,
  triggerWavePulse,
} from '@/src/render/fx'
import { playSfx, startMusic, stopMusic } from '@/src/audio/sound'
import { haptic } from '@/src/render/haptics'
import { resetCamera, screenToCell, startCrtOff, triggerCamera } from '@/src/render/camera'
import { computeBoardView, projectPoint, type BoardView } from '@/src/render/projection'
import { getSettings } from '@/src/settings'
import { PictureCanvas, type PictureSink } from '@/src/render/PictureCanvas'
import { colors, fonts, scaledFont, sizes, space, themeColor } from '@/src/theme'

const G = sizes.game
const ROBOTS: RobotType[] = ['generator', 'laser', 'shield']
const focus = { x: 0, y: 0, s: 0 }
/** Délai avant de proposer l'Entraînement si le niveau du jour tarde à arriver. */
const LOADING_FALLBACK_MS = 3000

type Mode = 'daily' | 'training'
interface Setup {
  mode: Mode
  daily: DailyLevel | null
  notice: string | null
}

/** Écran de jeu : charge le niveau du jour (ou l'Entraînement si les données sont indisponibles). */
export default function GameScreen() {
  const params = useLocalSearchParams<{ mode?: string; run?: string }>()
  const wantDaily = params.mode === 'daily'
  const [setup, setSetup] = useState<Setup | null>(null)
  const [slow, setSlow] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (setup) return
    const id = setTimeout(() => setSlow(true), LOADING_FALLBACK_MS)
    return () => clearTimeout(id)
  }, [setup])

  useEffect(() => {
    let alive = true
    async function load() {
      if (!wantDaily) {
        setSetup({ mode: 'training', daily: null, notice: null })
        return
      }
      let d = getDailyLevel()
      if (!d) {
        const r = await fetchDailyLevel()
        d = r.kind === 'ok' ? r.level : null
        if (d) setDailyLevel(d)
      }
      if (!alive) return
      // Le joueur a peut-être déjà choisi l'Entraînement pendant l'attente : on ne l'écrase pas.
      setSetup(
        (prev) =>
          prev ??
          (d
            ? { mode: 'daily', daily: d, notice: d.stale ? 'Données d’hier : source indisponible' : null }
            : { mode: 'training', daily: null, notice: 'Données de marché indisponibles : Entraînement' }),
      )
    }
    void load()
    return () => {
      alive = false
    }
  }, [wantDaily])

  if (!setup) {
    return (
      <SafeAreaView style={[styles.screen, styles.centered]}>
        <StateView kind="loading" message="Génération du niveau du jour…" />
        {slow ? (
          <NeonButton
            small
            variant="ghost"
            title="▶ JOUER L’ENTRAÎNEMENT"
            accessibilityLabel="Jouer l’Entraînement pendant le chargement"
            onPress={() =>
              setSetup(
                (prev) => prev ?? { mode: 'training', daily: null, notice: 'Chargement trop long : Entraînement' },
              )
            }
          />
        ) : null}
        <CoinGeckoAttribution />
      </SafeAreaView>
    )
  }
  return (
    <GameView
      key={`${params.run ?? ''}-${setup.mode}-${attempt}`}
      setup={setup}
      onRestart={() => setAttempt((a) => a + 1)}
    />
  )
}

function GameView({ setup, onRestart }: { setup: Setup; onRestart: () => void }) {
  const router = useRouter()
  const labels: LevelLabels = useMemo(() => levelLabels(setup.daily), [setup.daily])
  const seed = setup.daily ? dateSeed(setup.daily.date) : 1
  const bossText = labels.boss ? 'RUG ' + labels.boss.symbol : setup.daily?.boss ? 'RUG' : null

  const [initial] = useState<GameState>(() =>
    createGame(setup.daily ? fromDailyLevel(setup.daily) : TRAINING_LEVEL, seed),
  )
  const hasBoss = initial.level.boss !== null
  const stateRef = useRef<GameState | null>(initial)
  const layoutRef = useRef<BoardView | null>(null)
  const sink = useRef<PictureSink | null>(null)
  const cockpitOpenRef = useRef(false)
  const cockpitUsedRef = useRef(false)
  const speedUsedRef = useRef(false)
  const endedRef = useRef(false)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])

  const [hud, setHud] = useState<Hud>(() => snapshot(initial, false, false))
  const [boardLabel, setBoardLabel] = useState(() => boardA11yLabel(initial))
  const [selected, setSelected] = useState<RobotType>('generator')
  const selectRobot = useCallback((r: RobotType) => {
    haptic.tap()
    setSelected(r)
  }, [])
  const [toast, setToast] = useState<{ text: string; tone: ToastTone } | null>(setup.notice ? { text: setup.notice, tone: 'info' } : null)
  const [banner, setBanner] = useState<BannerData | null>(null)
  const selectedRef = useRef<RobotType>('generator')
  const bannerId = useRef(0)
  const [cockpitOpen, setCockpitOpen] = useState(false)
  // palette : éclat quand un robot redevient posable (énergie suffisante + recharge finie)
  const [readyFlash] = useState(() => ({
    generator: new Animated.Value(0),
    laser: new Animated.Value(0),
    shield: new Animated.Value(0),
  }))
  // palette : secousse et éclair de refus quand l'énergie manque ou que la recharge est en cours (visuel seul)
  const [denyShake] = useState(() => ({
    generator: new Animated.Value(0),
    laser: new Animated.Value(0),
    shield: new Animated.Value(0),
  }))
  const [denyFlash] = useState(() => ({
    generator: new Animated.Value(0),
    laser: new Animated.Value(0),
    shield: new Animated.Value(0),
  }))
  const [energyShake] = useState(() => new Animated.Value(0))
  const [energyFlash] = useState(() => new Animated.Value(0))
  const triggerDenyFeedback = useCallback(
    (robot: RobotType, reason: string | null) => {
      if (reason !== 'energy' && reason !== 'cooldown') return
      const stepMs = Math.round(G.paletteDenyShakeMs / 4)
      const amp = G.paletteDenyShakePx
      const shake = (v: Animated.Value) => {
        v.stopAnimation()
        v.setValue(0)
        Animated.sequence([
          Animated.timing(v, { toValue: -amp, duration: stepMs, useNativeDriver: true }),
          Animated.timing(v, { toValue: amp, duration: stepMs, useNativeDriver: true }),
          Animated.timing(v, { toValue: -Math.round(amp * 0.5), duration: stepMs, useNativeDriver: true }),
          Animated.timing(v, { toValue: 0, duration: stepMs, useNativeDriver: true }),
        ]).start()
      }
      const flash = (v: Animated.Value) => {
        v.stopAnimation()
        v.setValue(1)
        Animated.timing(v, { toValue: 0, duration: G.paletteDenyFlashMs, useNativeDriver: true }).start()
      }
      shake(denyShake[robot])
      flash(denyFlash[robot])
      if (reason === 'energy') {
        shake(energyShake)
        flash(energyFlash)
      }
    },
    [denyShake, denyFlash, energyShake, energyFlash],
  )
  const prevReady = useRef<Record<RobotType, boolean> | null>(null)
  useEffect(() => {
    const next = readyRobots(hud)
    for (const r of newlyReady(prevReady.current, next, hud.status)) {
      readyFlash[r].setValue(1)
      Animated.timing(readyFlash[r], { toValue: 0, duration: G.paletteReadyFlashMs, useNativeDriver: true }).start()
    }
    prevReady.current = next
  }, [hud, readyFlash])

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms))
  }, [])

  const showToast = useCallback(
    (text: string, tone: ToastTone = 'info') => {
      const t = { text, tone }
      setToast(t)
      later(() => setToast((cur) => (cur === t ? null : cur)), G.toastMs)
    },
    [later],
  )
  const showBanner = useCallback(
    (b: Omit<BannerData, 'id'>) => {
      const id = ++bannerId.current
      setBanner({ ...b, id })
      later(() => setBanner((cur) => (cur && cur.id === id ? null : cur)), G.bannerMs)
    },
    [later],
  )

  const openCockpit = useCallback(() => {
    const s = stateRef.current
    if (!s || cockpitOpenRef.current || !cockpitAvailable(s, cockpitUsedRef.current)) return
    cancelRecycleHold()
    cancelCellPress()
    cockpitUsedRef.current = true
    cockpitOpenRef.current = true
    setCockpitOpen(true)
    playSfx('cockpit')
  }, [])

  const finish = useCallback(
    (s: GameState) => {
      if (endedRef.current) return
      endedRef.current = true
      later(() => {
        router.replace({
          pathname: '/results',
          params: {
            mode: setup.mode,
            date: setup.daily?.date ?? '',
            victory: s.status === 'victory' ? '1' : '0',
            kills: String(s.kills),
            energy: String(s.energy),
            cockpit: String(s.cockpitPoints),
            score: String(s.score),
            waves: String(s.wavesStarted),
            totalWaves: String(s.level.waves.length),
            tip: defeatTip(s) ?? '',
          },
        })
      }, G.endDelayMs)
    },
    [later, router, setup.mode, setup.daily],
  )

  const handleEvents = useCallback(
    (events: readonly GameEvent[], now: number) => {
      for (const e of events) {
        switch (e.type) {
          case 'placed':
            haptic.placed()
            playSfx('place')
            registerPlaced(now, e.col, e.lane, e.robot)
            break
          case 'recycled':
            haptic.placed()
            playSfx('energy')
            registerRecycled(now, e.col, e.lane, e.refund, e.robot)
            break
          case 'killed':
            haptic.killed()
            playSfx(e.boss ? 'boss' : 'kill')
            registerKill(now, e.x, e.lane, e.alien, e.boss)
            if (streak.count >= G.fx.comboMinShow) playSfx('combo')
            if (e.boss) triggerShake(now, G.fx.shakeBossKill)
            break
          case 'produced':
            spawnPopup(e.col + 0.5, e.lane + 0.2, '+' + e.amount, 'gold', now, G.fx.producedPopupFont)
            playSfx('energy')
            break
          case 'robotDestroyed':
            haptic.robotDestroyed()
            playSfx('hit')
            spawnRing(e.col + 0.5, e.lane + 0.5, now, 'danger')
            spawnParticles(e.col + 0.5, e.lane + 0.5, G.fx.killParticles, 'danger', now)
            spawnPopup(e.col + 0.5, e.lane + 0.3, 'PERDU', 'danger', now)
            triggerShake(now, G.fx.shakeRobotLost)
            break
          case 'waveStart': {
            playSfx('wave')
            triggerWavePulse(now)
            const v = layoutRef.current
            if (v) {
              projectPoint(v, v.span * 0.8, v.lanes / 2, focus)
              triggerCamera('wave', now, focus.x, focus.y)
            }
            const l = labels.waves[e.wave - 1]
            showBanner(
              waveBannerMeta({
                wave: e.wave,
                totalWaves: e.totalWaves,
                alien: dominantWaveAlien(stateRef.current?.level.waves[e.wave - 1]?.aliens),
                label: l,
              }),
            )
            break
          }
          case 'bossSpawned':
            haptic.boss()
            playSfx('boss')
            triggerShake(now, G.fx.shakeBossSpawn)
            triggerBossSpawn(e.lane, (layoutRef.current?.cols ?? 9) + 0.3, now)
            if (layoutRef.current) {
              projectPoint(layoutRef.current, layoutRef.current.cols + 0.3, e.lane + 0.5, focus)
              triggerCamera('boss', now, focus.x, focus.y)
            }
            showBanner(waveBannerMeta({ wave: 0, totalWaves: 0, alien: null, boss: true, label: labels.boss }))
            // Le Cockpit se lance automatiquement à l'arrivée du boss s'il n'a pas encore été utilisé.
            later(openCockpit, 900)
            break
          case 'victory':
            haptic.victory()
            playSfx('victory')
            stopMusic()
            registerVictory(now, GAME_CONFIG.grid.cols, GAME_CONFIG.grid.lanes)
            if (layoutRef.current)
              triggerCamera('victory', now, layoutRef.current.width / 2, layoutRef.current.height / 2)
            break
          case 'defeat':
            haptic.defeat()
            playSfx('defeat')
            stopMusic()
            triggerShake(now, G.fx.shakeDefeat)
            startCrtOff(now)
            break
        }
      }
    },
    [labels, showBanner, later, openCockpit],
  )

  // boucle de jeu : pas fixe dans le moteur, dt bridé à 250 ms
  const handleEventsRef = useRef(handleEvents)
  const finishRef = useRef(finish)
  const showToastRef = useRef(showToast)
  useEffect(() => {
    handleEventsRef.current = handleEvents
    finishRef.current = finish
    showToastRef.current = showToast
  }, [handleEvents, finish, showToast])

  useEffect(() => {
    let raf = 0
    let last = -1
    let key = ''
    let a11yAt = -Infinity
    let a11yLabel = ''
    resetFx()
    resetCamera()
    let quality = getSettings().quality
    setFxQuality(quality)
    const laserLocks = new Map<number, number>()
    const damageSteps = new Map<number, number>()
    let clearedToasted = 0
    const frame = () => {
      const now = performance.now()
      const dt = last < 0 ? 0 : Math.min(now - last, G.maxFrameMs)
      last = now
      let s = stateRef.current as GameState
      if (!cockpitOpenRef.current) {
        if (s.status === 'playing' && !s.paused && dt > 0) {
          const r = step(s, dt)
          s = r.state
          stateRef.current = s
          if (r.events.length) handleEventsRef.current(r.events, now)
          if (newLaserLocks(s, laserLocks) > 0) playSfx('shoot')
          if (newAlienDamageSteps(s, damageSteps) > 0) playSfx('impact')
          if (s.status !== 'playing') finishRef.current(s)
        }
        const l = layoutRef.current
        const sk = sink.current
        if (l && l.frontCell > 0 && sk) {
          const cur = s
          const q = getSettings().quality
          if (q !== quality) {
            quality = q
            setFxQuality(q)
          }
          sk(
            createPicture(
              (c) => drawGame(c, cur, l, now, { bossLabel: bossText, selected: selectedRef.current, quality: q }),
              {
                width: l.width,
                height: l.height,
              },
            ),
          )
        }
      }
      // résumé TalkBack de la grille : recalculé au plus 1 fois par seconde, état React seulement s'il change
      if (now - a11yAt >= 1000) {
        a11yAt = now
        const lbl = boardA11yLabel(s)
        if (lbl !== a11yLabel) {
          a11yLabel = lbl
          setBoardLabel(lbl)
        }
      }
      const k = hudKeyFor(s, cockpitUsedRef.current, speedUsedRef.current)
      if (k !== key) {
        key = k
        const h = snapshot(s, cockpitUsedRef.current, speedUsedRef.current)
        setHud(h)
        // vague repoussée : petit message une seule fois, pendant le calme avant la suivante (affichage seulement)
        if (waveCleared(h) && h.wave !== clearedToasted) {
          clearedToasted = h.wave
          triggerWaveClear(now)
          showToastRef.current(`Vague ${h.wave} repoussée ! Renforce ta défense.`, 'success')
        }
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    const t = timers.current
    return () => {
      cancelAnimationFrame(raf)
      for (const id of t) clearTimeout(id)
    }
  }, [bossText])

  useEffect(() => {
    selectedRef.current = selected
  }, [selected])

  // musique de partie (boucle) : coupée en fin de partie et en quittant l'écran
  useEffect(() => {
    startMusic()
    return () => stopMusic()
  }, [])

  // message de démarrage (données indisponibles / périmées) : masqué après quelques secondes
  useEffect(() => {
    if (!setup.notice) return
    const t = setTimeout(() => setToast((cur) => (cur && cur.text === setup.notice ? null : cur)), G.bannerMs * 2)
    return () => clearTimeout(t)
  }, [setup.notice])

  // mise en pause automatique si l'appli passe en arrière-plan
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      const s = stateRef.current
      if (st !== 'active' && !cockpitOpenRef.current && s && s.status === 'playing' && !s.paused) stateRef.current = setPaused(s, true)
    })
    return () => sub.remove()
  }, [])

  // bouton Retour d'Android : pause d'abord (puis reprise), jamais une sortie directe en pleine partie
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const s = stateRef.current
      if (cockpitOpenRef.current || !s) return true
      if (s.status !== 'playing') return true // l'écran de résultats arrive tout seul
      stateRef.current = setPaused(s, !s.paused)
      return true
    })
    return () => sub.remove()
  }, [])

  function onCanvasLayout(e: LayoutChangeEvent) {
    const { width, height } = e.nativeEvent.layout
    layoutRef.current = computeBoardView(
      width,
      height,
      GAME_CONFIG.grid.cols,
      GAME_CONFIG.grid.lanes,
      G.spawnMarginCells,
      G.view,
    )
  }

  function onPressIn(x: number, y: number) {
    const l = layoutRef.current
    const s = stateRef.current
    if (!l || !s || s.status !== 'playing' || s.paused) return
    const now = performance.now()
    const cell = screenToCell(l, now, x, y)
    if (!cell) return
    const r = robotAt(s, cell.lane, cell.col)
    if (r) {
      cancelCellPress()
      const refund = Math.floor(GAME_CONFIG.robots[r.type].cost * GAME_CONFIG.recycleRefundRatio)
      startRecycleHold(cell.lane, cell.col, refund, now)
    } else {
      cancelRecycleHold()
      startCellPress(cell.lane, cell.col)
    }
  }

  function onPressOut() {
    cancelRecycleHold()
    cancelCellPress()
  }

  function onTap(x: number, y: number) {
    cancelRecycleHold()
    cancelCellPress()
    const l = layoutRef.current
    const s = stateRef.current
    if (!l || !s) return
    const now = performance.now()
    const cell = screenToCell(l, now, x, y)
    if (!cell) return
    if (robotAt(s, cell.lane, cell.col)) {
      haptic.denied()
      registerCellDenied(cell.lane, cell.col, now)
      showToast(actionFailureText('occupied'), 'deny')
      return
    }
    const r = placeRobot(s, selected, cell.lane, cell.col)
    if (r.ok) {
      stateRef.current = r.state
      handleEvents(r.events, now)
    } else {
      haptic.denied()
      registerCellDenied(cell.lane, cell.col, now)
      triggerDenyFeedback(selected, r.reason)
      const deficit = r.reason === 'energy' ? energyDeficit(s.energy, GAME_CONFIG.robots[selected].cost) : 0
      showToast(deficit > 0 ? `${actionFailureText('energy')} (manque ${deficit} ⚡)` : actionFailureText(r.reason), 'deny')
    }
  }

  function onLongPress(x: number, y: number) {
    cancelRecycleHold()
    cancelCellPress()
    const l = layoutRef.current
    const s = stateRef.current
    if (!l || !s) return
    const cell = screenToCell(l, performance.now(), x, y)
    if (!cell) return
    const r = recycleRobot(s, cell.lane, cell.col)
    if (r.ok) {
      stateRef.current = r.state
      handleEvents(r.events, performance.now())
      const ev = r.events[0]
      if (ev?.type === 'recycled') showToast(`Recyclé : +${ev.refund} ⚡`, 'success')
    } else {
      showToast(actionFailureText(r.reason), 'deny')
    }
  }

  function togglePause() {
    cancelRecycleHold()
    cancelCellPress()
    const s = stateRef.current
    if (s && s.status === 'playing') stateRef.current = setPaused(s, !s.paused)
  }
  function toggleSpeed() {
    const s = stateRef.current
    if (!s) return
    speedUsedRef.current = true
    const next = setSpeed(s, s.speed === 1 ? 2 : 1)
    stateRef.current = next
    showToast(next.speed === 2 ? 'Vitesse ×2 : les vagues arrivent deux fois plus vite' : 'Vitesse normale')
  }
  function quit() {
    router.replace('/')
  }
  /** ✕ : une partie en cours se met d'abord en pause (menu Reprendre / Quitter), pour ne jamais perdre une partie d'un appui. */
  function requestQuit() {
    const s = stateRef.current
    if (s && s.status === 'playing' && !s.paused) {
      stateRef.current = setPaused(s, true)
      return
    }
    quit()
  }

  const onCockpitDone = useCallback(
    (res: CockpitResult) => {
      const s = stateRef.current
      if (s) stateRef.current = applyCockpitResult(s, res)
      cockpitOpenRef.current = false
      setCockpitOpen(false)
      showToast(`Cockpit : +${res.points} pts · -${res.energyPenalty} ⚡`, 'success')
    },
    [showToast],
  )

  const levelTitle = setup.mode === 'daily' ? `Niveau du jour ${setup.daily?.date ?? 'n/d'}` : 'Entraînement'
  const cleared = waveCleared(hud)
  const waveIdx = cleared ? -1 : hud.wave - 1
  const waveLabel: TokenLabel | null = waveIdx >= 0 ? (labels.waves[waveIdx] ?? null) : null
  const waveAlien = waveIdx >= 0 ? setup.daily?.waves?.[waveIdx]?.alienType : undefined

  return (
    <SafeAreaView style={styles.screen} edges={['left', 'right', 'bottom', 'top']}>
      {/* barre du haut */}
      <GameTopBar
        hud={hud}
        levelTitle={levelTitle}
        waveLabel={waveLabel}
        waveAlien={waveAlien}
        cockpitOpen={cockpitOpen}
        onQuit={requestQuit}
        onCockpit={openCockpit}
        onSpeed={toggleSpeed}
        onPause={togglePause}
      />

      <View style={styles.body}>
        {/* palette */}
        <View style={styles.hud}>
          <Animated.View style={[styles.energyWrap, { transform: [{ translateX: energyShake }] }]}>
            <Animated.View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                {
                  backgroundColor: themeColor('danger', getSettings().colorblind),
                  borderRadius: sizes.radius,
                  opacity: energyFlash.interpolate({ inputRange: [0, 1], outputRange: [0, G.paletteDenyFlashAlpha] }),
                },
              ]}
            />
            <Text style={styles.energy} accessibilityLabel={'Énergie ' + hud.energy}>
              ⚡ {hud.energy}
            </Text>
          </Animated.View>
          {ROBOTS.map((r) => (
            <PaletteItem
              key={r}
              robot={r}
              energy={hud.energy}
              cooldown={hud.cooldown[r]}
              selected={selected === r}
              bonus={labels.robots[r]}
              flash={readyFlash[r]}
              denyShake={denyShake[r]}
              denyFlash={denyFlash[r]}
              onSelect={selectRobot}
            />
          ))}
          <View style={styles.hudFooter}>
            <Text style={[styles.hudHelp, { fontSize: scaledFont(G.hudHelpFont, getSettings().textSize) }]}>
              Appui long : recycler (+50 %)
            </Text>
            <CoinGeckoAttribution />
          </View>
        </View>

        {/* grille */}
        <Pressable
          style={styles.canvasWrap}
          accessibilityLabel={boardLabel}
          accessibilityHint="Touche une case pour poser le robot choisi, appui long pour recycler"
          onLayout={onCanvasLayout}
          delayLongPress={G.longPressMs}
          onPressIn={(e) => onPressIn(e.nativeEvent.locationX, e.nativeEvent.locationY)}
          onPressOut={onPressOut}
          onPress={(e) => onTap(e.nativeEvent.locationX, e.nativeEvent.locationY)}
          onLongPress={(e) => onLongPress(e.nativeEvent.locationX, e.nativeEvent.locationY)}
        >
          <PictureCanvas sinkRef={sink} style={StyleSheet.absoluteFill} />
          <WaveBanner banner={banner} />
          {hud.hint && !cockpitOpen ? (
            <View pointerEvents="none" style={[styles.hint, { borderColor: themeColor('accent', getSettings().colorblind) }]}>
              <View style={[styles.hintBadge, { backgroundColor: themeColor('accent', getSettings().colorblind) }]}>
                <Text style={styles.hintBadgeText}>ASTUCE</Text>
              </View>
              <Text style={[styles.hintTitle, { fontSize: scaledFont(sizes.font.sm, getSettings().textSize) }]}>
                Touche une case de la grille pour poser le robot choisi
              </Text>
              <Text style={[styles.hintText, { fontSize: scaledFont(sizes.font.sm, getSettings().textSize) }]}>
                {placementHint(selected)}
              </Text>
            </View>
          ) : null}
          {toast ? (
            <View pointerEvents="none" style={styles.toast}>
              <View
                accessibilityRole="alert"
                style={[styles.toastPill, { borderColor: themeColor(toastStyle(toast.tone).colorKey, getSettings().colorblind) }]}
              >
                <Text style={[styles.toastIcon, { color: themeColor(toastStyle(toast.tone).colorKey, getSettings().colorblind) }]}>
                  {toastStyle(toast.tone).icon}
                </Text>
                <Text style={[styles.toastText, { fontSize: scaledFont(sizes.font.sm, getSettings().textSize) }]}>
                  {toast.text}
                </Text>
              </View>
            </View>
          ) : null}
          {hud.status !== 'playing' ? (
            <View pointerEvents="none" style={styles.overlay}>
              <Text style={[styles.bigText, { color: hud.status === 'victory' ? colors.accent : themeColor('danger', getSettings().colorblind) }]}>
                {hud.status === 'victory' ? 'VICTOIRE !' : 'PERCÉ !'}
              </Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      {hud.paused && hud.status === 'playing' && !cockpitOpen ? (
        <PauseOverlay hud={hud} levelTitle={levelTitle} onResume={togglePause} onRestart={onRestart} onQuit={quit} />
      ) : null}

      {cockpitOpen ? (
        <CockpitOverlay
          seed={seed ^ 0x9e3779b9}
          waves={hud.totalWaves}
          boss={hasBoss}
          bossLabel={labels.boss?.symbol ?? null}
          onDone={onCockpitDone}
        />
      ) : null}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  centered: { alignItems: 'center', justifyContent: 'center', gap: sizes.gap },
  dim: { color: colors.textDim, fontSize: sizes.font.sm },
  dimSmall: { color: colors.textDim, fontSize: sizes.font.xs },
  body: { flex: 1, flexDirection: 'row' },
  hud: { width: G.hudWidth, paddingHorizontal: sizes.gap, gap: sizes.gap / 2 },
  energyWrap: { borderRadius: sizes.radius, overflow: 'hidden', paddingHorizontal: space.xs },
  energy: { color: colors.generator, fontFamily: fonts.pixel, fontSize: sizes.pixel.md, paddingVertical: space.xs },
  hudHelp: { color: colors.textDim, fontSize: G.hudHelpFont },
  hudFooter: { marginTop: 'auto', gap: sizes.gap / 2, paddingBottom: sizes.gap / 2 },
  canvasWrap: { flex: 1 },
  hint: {
    position: 'absolute',
    bottom: sizes.gap * 4,
    alignSelf: 'center',
    maxWidth: '90%',
    alignItems: 'center',
    gap: space.xs,
    backgroundColor: colors.overlay,
    borderWidth: sizes.border,
    borderColor: colors.accent,
    borderRadius: sizes.radius,
    paddingHorizontal: sizes.pad,
    paddingVertical: sizes.gap / 2,
  },
  hintTitle: { color: colors.accent, fontSize: sizes.font.sm, fontWeight: '700', textAlign: 'center' },
  hintText: { color: colors.text, fontSize: sizes.font.sm, textAlign: 'center' },
  toast: { position: 'absolute', bottom: sizes.gap, left: 0, right: 0, alignItems: 'center' },
  toastPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    maxWidth: '90%',
    backgroundColor: colors.overlay,
    borderWidth: sizes.border,
    borderRadius: 999,
    paddingHorizontal: sizes.pad,
    paddingVertical: sizes.gap / 2,
  },
  toastIcon: { fontSize: sizes.font.sm, fontWeight: '700' },
  toastText: { color: colors.text, fontSize: sizes.font.sm, fontWeight: '600', flexShrink: 1 },
  hintBadge: { borderRadius: sizes.radius / 2, paddingHorizontal: space.sm, paddingVertical: 2 },
  hintBadgeText: { fontFamily: fonts.pixel, fontSize: sizes.pixel.sm, color: colors.buttonText, letterSpacing: 1 },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    gap: sizes.pad,
  },
  bigText: {
    color: colors.text,
    fontFamily: fonts.pixel,
    fontSize: sizes.pixel.xl,
    letterSpacing: 2,
    textAlign: 'center',
  },
})
