import { createPicture } from '@shopify/react-native-skia'
import { useEffect, useRef, type MutableRefObject } from 'react'
import { playSfx } from '@/src/audio/sound'
import type { Hud } from '@/src/game/hud'
import { createLoopRunner } from '@/src/game/loop'
import type { GameEvent, GameState, RobotType } from '@/src/game/types'
import { resetCamera } from '@/src/render/camera'
import { drawGame } from '@/src/render/drawGame'
import { resetFx, setFxQuality, triggerWaveClear } from '@/src/render/fx'
import type { PictureSink } from '@/src/render/PictureCanvas'
import type { BoardView } from '@/src/render/projection'
import { getSettings } from '@/src/settings'
import { sizes } from '@/src/theme'

const G = sizes.game

export interface UseGameLoopParams {
  stateRef: MutableRefObject<GameState | null>
  layoutRef: MutableRefObject<BoardView | null>
  sinkRef: MutableRefObject<PictureSink | null>
  cockpitOpenRef: MutableRefObject<boolean>
  cockpitUsedRef: MutableRefObject<boolean>
  speedUsedRef: MutableRefObject<boolean>
  selectedRef: MutableRefObject<RobotType>
  bossText: string | null
  onEvents: (events: readonly GameEvent[], now: number) => void
  onFinish: (state: GameState) => void
  onWaveClearedToast: (wave: number) => void
  onHud: (hud: Hud) => void
  onBoardLabel: (label: string) => void
}

/**
 * Boucle d'animation (requestAnimationFrame) de l'écran de jeu : pas borné à maxFrameMs,
 * simulation moteur, dessin Skia, synchronisation qualité, résumé TalkBack et HUD dédupliqué.
 */
export function useGameLoop({
  stateRef,
  layoutRef,
  sinkRef,
  cockpitOpenRef,
  cockpitUsedRef,
  speedUsedRef,
  selectedRef,
  bossText,
  onEvents,
  onFinish,
  onWaveClearedToast,
  onHud,
  onBoardLabel,
}: UseGameLoopParams): void {
  const callbacksRef = useRef({ onEvents, onFinish, onWaveClearedToast, onHud, onBoardLabel })
  useEffect(() => {
    callbacksRef.current = { onEvents, onFinish, onWaveClearedToast, onHud, onBoardLabel }
  }, [onEvents, onFinish, onWaveClearedToast, onHud, onBoardLabel])

  useEffect(() => {
    let raf = 0
    resetFx()
    resetCamera()
    const initialQuality = getSettings().quality
    setFxQuality(initialQuality)

    const tick = createLoopRunner({
      maxFrameMs: G.maxFrameMs,
      initialQuality,
      getState: () => stateRef.current as GameState,
      setState: (next) => {
        stateRef.current = next
      },
      isCockpitOpen: () => cockpitOpenRef.current,
      isCockpitUsed: () => cockpitUsedRef.current,
      isSpeedUsed: () => speedUsedRef.current,
      getQuality: () => getSettings().quality,
      onQualityChange: (q) => setFxQuality(q),
      onEvents: (events, now) => callbacksRef.current.onEvents(events, now),
      onShoot: () => playSfx('shoot'),
      onImpact: () => playSfx('impact'),
      onFinish: (s) => callbacksRef.current.onFinish(s),
      onDraw: (s, now, quality) => {
        const l = layoutRef.current
        const sk = sinkRef.current
        if (!l || l.frontCell <= 0 || !sk) return
        sk(
          createPicture(
            (c) => drawGame(c, s, l, now, { bossLabel: bossText, selected: selectedRef.current, quality }),
            {
              width: l.width,
              height: l.height,
            },
          ),
        )
      },
      onBoardLabel: (lbl) => callbacksRef.current.onBoardLabel(lbl),
      onHud: (h) => callbacksRef.current.onHud(h),
      onWaveCleared: (wave, now) => {
        triggerWaveClear(now)
        callbacksRef.current.onWaveClearedToast(wave)
      },
    })

    const frame = () => {
      tick(performance.now())
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
    }
  }, [bossText, cockpitOpenRef, cockpitUsedRef, layoutRef, selectedRef, sinkRef, speedUsedRef, stateRef])
}
