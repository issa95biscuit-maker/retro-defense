import { StyleSheet, Text, View } from 'react-native'
import { NeonButton } from '@/components/neon-button'
import {
  alienBadge,
  cockpitButtonInfo,
  waveBarTone,
  waveCleared,
  waveProgress,
  waveTitle,
  type Hud,
} from '@/src/game/hud'
import type { AlienType } from '@/src/game/level-types'
import { speedButtonLabel, tokenText, type TokenLabel } from '@/src/game/view'
import { getSettings } from '@/src/settings'
import { colors, fonts, scaledFont, sizes, themeColor } from '@/src/theme'

interface Props {
  hud: Hud
  /** « Niveau du jour AAAA-MM-JJ » (date « n/d » si absente) ou « Entraînement ». */
  levelTitle: string
  /** Variation du token de la vague en cours (null entre deux vagues ou si absente). */
  waveLabel: TokenLabel | null
  waveAlien?: AlienType
  cockpitOpen: boolean
  onQuit: () => void
  onCockpit: () => void
  onSpeed: () => void
  onPause: () => void
}

/** Barre du haut de l'écran de jeu : ✕, badge de vague + marché, stats, jauge de vague, Cockpit, vitesse, pause. Affichage seulement. */
export function GameTopBar({
  hud,
  levelTitle,
  waveLabel,
  waveAlien,
  cockpitOpen,
  onQuit,
  onCockpit,
  onSpeed,
  onPause,
}: Props) {
  const cleared = waveCleared(hud)
  const { colorblind: cb, textSize } = getSettings()
  const upCol = themeColor('up', cb)
  const downCol = themeColor('down', cb)
  const dangerCol = themeColor('danger', cb)
  const bossCol = themeColor('boss', cb)
  const goldCol = themeColor('gold', cb)
  const toneCol = themeColor(waveBarTone(hud), cb)
  const alien = alienBadge(waveAlien)
  const alienCol = alien ? themeColor(alien.colorKey, cb) : null
  const progressPct = Math.round(waveProgress(hud) * 100)
  const cockpit = cockpitButtonInfo({ ready: hud.cockpitReady, open: cockpitOpen, used: hud.cockpitUsed })
  const smallFont = scaledFont(sizes.font.xs, textSize)

  return (
    <View style={styles.topBar}>
      <NeonButton small variant="ghost" title="✕" accessibilityLabel="Mettre en pause et quitter" onPress={onQuit} />
      <View style={styles.waveBox}>
        <View style={styles.row}>
          <View style={[styles.waveBadge, { borderColor: toneCol }]}>
            <Text style={[styles.waveText, { color: cleared || hud.bossOnField ? toneCol : colors.text }]} numberOfLines={1}>
              {waveTitle(hud)}
            </Text>
          </View>
          {alien && alienCol ? (
            <View style={[styles.alienChip, { borderColor: alienCol }]}>
              <Text style={[styles.chipText, { color: alienCol, fontSize: smallFont }]} numberOfLines={1}>
                {alien.shape} {alien.name}
              </Text>
            </View>
          ) : null}
          {waveLabel ? (
            <Text
              style={[
                styles.marketText,
                {
                  fontSize: smallFont,
                  color: waveLabel.down ? downCol : waveLabel.down === false ? upCol : colors.textDim,
                },
              ]}
              numberOfLines={1}
            >
              {tokenText(waveLabel)}
            </Text>
          ) : null}
          {hud.bossOnField ? (
            <View style={[styles.bossPill, { backgroundColor: bossCol }]}>
              <Text style={styles.bossPillText} numberOfLines={1}>
                ◆ BOSS
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.row}>
          <Text style={[styles.levelText, { fontSize: smallFont }]} numberOfLines={1}>
            {levelTitle}
          </Text>
          <View style={[styles.statChip, { borderColor: goldCol }]}>
            <Text
              style={[styles.statText, { color: goldCol, fontSize: smallFont }]}
              numberOfLines={1}
              accessibilityLabel={`Score ${hud.score}`}
            >
              ★ {hud.score}
            </Text>
          </View>
          <Text
            style={[styles.dimSmall, { fontSize: smallFont }]}
            numberOfLines={1}
            accessibilityLabel={`${hud.kills} éliminés`}
          >
            {hud.kills} élim.
          </Text>
          {hud.wave > 0 && hud.aliensLeft > 0 ? (
            <View style={[styles.statChip, { borderColor: dangerCol }]}>
              <Text
                style={[styles.statText, { color: dangerCol, fontSize: smallFont }]}
                numberOfLines={1}
                accessibilityLabel={`${hud.aliensLeft} aliens restants`}
              >
                👾 {hud.aliensLeft}
              </Text>
            </View>
          ) : cleared ? (
            <View style={[styles.statChip, { borderColor: upCol }]}>
              <Text style={[styles.statText, { color: upCol, fontSize: smallFont }]} numberOfLines={1}>
                ✔ Calme
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <NeonButton
        small
        variant="warn"
        title={cockpit.title}
        disabled={!hud.cockpitReady || cockpitOpen}
        pulse={hud.cockpitReady && !cockpitOpen}
        accessibilityLabel={cockpit.accessibilityLabel}
        onPress={onCockpit}
      />
      <NeonButton
        small
        variant={hud.speed === 2 ? 'primary' : 'ghost'}
        title={speedButtonLabel(hud.speed)}
        pulse={hud.speedPulse}
        accessibilityLabel={
          hud.speed === 2
            ? 'Vitesse double, toucher pour revenir à la normale'
            : 'Vitesse normale, toucher pour accélérer ×2'
        }
        onPress={onSpeed}
      />
      <NeonButton
        small
        variant="ghost"
        title={hud.paused ? '▶' : 'II'}
        accessibilityLabel={hud.paused ? 'Reprendre' : 'Pause'}
        onPress={onPause}
      />

      <View pointerEvents="none" style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${progressPct}%`, backgroundColor: toneCol }]} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  topBar: {
    height: sizes.game.topBarHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: sizes.gap,
    paddingHorizontal: sizes.pad,
    backgroundColor: colors.panel,
    borderBottomWidth: sizes.border,
    borderBottomColor: colors.panelBorder,
  },
  waveBox: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  waveBadge: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    backgroundColor: colors.bg,
    flexShrink: 1,
  },
  waveText: { color: colors.text, fontFamily: fonts.pixel, fontSize: sizes.pixel.sm },
  alienChip: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 0,
    backgroundColor: colors.bg,
  },
  chipText: { fontWeight: '700' },
  marketText: { fontWeight: '700', flexShrink: 1 },
  bossPill: {
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  bossPillText: {
    color: colors.buttonText,
    fontFamily: fonts.pixel,
    fontSize: sizes.pixel.xs,
  },
  levelText: { color: colors.textDim, flexShrink: 1 },
  statChip: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 0,
    backgroundColor: colors.bg,
  },
  statText: { fontWeight: '700' },
  dimSmall: { color: colors.textDim },
  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 2,
    backgroundColor: colors.hpBack,
  },
  progressFill: {
    height: '100%',
  },
})
