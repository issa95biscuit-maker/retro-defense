import { StyleSheet, Text, View } from 'react-native'
import { NeonButton } from '@/components/neon-button'
import { waveCleared, waveTitle, type Hud } from '@/src/game/hud'
import type { AlienType } from '@/src/game/level-types'
import { tokenText, alienNameFr, speedButtonLabel, type TokenLabel } from '@/src/game/view'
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

/** Barre du haut de l'écran de jeu : ✕, vague, score, Cockpit, vitesse, pause. Affichage seulement. */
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
  return (
    <View style={styles.topBar}>
      <NeonButton small variant="ghost" title="✕" accessibilityLabel="Mettre en pause et quitter" onPress={onQuit} />
      <View style={styles.waveBox}>
        <Text style={styles.waveText} numberOfLines={1}>
          <Text style={cleared ? { color: upCol } : null}>{waveTitle(hud)}</Text>
          {waveLabel ? (
            <Text
              style={{ color: waveLabel.down ? downCol : waveLabel.down === false ? upCol : colors.textDim }}
            >
              {'  '}
              {tokenText(waveLabel)}
              {waveAlien ? ' · ' + alienNameFr(waveAlien) : ''}
            </Text>
          ) : null}
          {hud.bossOnField ? <Text style={{ color: bossCol }}>{'  '}BOSS</Text> : null}
        </Text>
        <Text style={[styles.dimSmall, { fontSize: scaledFont(sizes.font.xs, textSize) }]} numberOfLines={1}>
          {levelTitle} · Score {hud.score} · {hud.kills} éliminés
          {hud.wave > 0 && hud.aliensLeft > 0 ? (
            <Text style={[styles.aliensLeft, { color: dangerCol }]} accessibilityLabel={`${hud.aliensLeft} aliens restants`}>
              {' · 👾 '}
              {hud.aliensLeft}
            </Text>
          ) : null}
        </Text>
      </View>
      <NeonButton
        small
        variant="warn"
        title="COCKPIT"
        disabled={!hud.cockpitReady || cockpitOpen}
        pulse={hud.cockpitReady && !cockpitOpen}
        accessibilityLabel="Cockpit : mini-jeu de tir, disponible"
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
  waveBox: { flex: 1 },
  aliensLeft: { color: colors.danger, fontWeight: '700' },
  waveText: { color: colors.text, fontFamily: fonts.pixel, fontSize: sizes.pixel.sm },
  dimSmall: { color: colors.textDim, fontSize: sizes.font.xs },
})
