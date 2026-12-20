import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { CoinGeckoAttribution } from '@/components/legal'
import { NeonButton } from '@/components/neon-button'
import { pauseSummary, type Hud } from '@/src/game/hud'
import { getSettings, subscribeSettings, updateSettings, type Settings } from '@/src/settings'
import { colors, fonts, scaledFont, sizes } from '@/src/theme'

interface Props {
  hud: Hud
  onResume: () => void
  onRestart: () => void
  onQuit: () => void
}

/**
 * Menu de pause en jeu : progression, raccourcis Son / Musique, Reprendre, Recommencer, Quitter.
 * Affichage et réglages uniquement : ne touche pas au moteur ni au score.
 */
export function PauseOverlay({ hud, onResume, onRestart, onQuit }: Props) {
  const [settings, setSettings] = useState<Settings>(getSettings)
  useEffect(() => subscribeSettings(setSettings), [])

  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <Text style={styles.title}>PAUSE</Text>
      <Text style={[styles.summary, { fontSize: scaledFont(sizes.font.sm, settings.textSize) }]}>
        {pauseSummary(hud)}
      </Text>
      <View style={styles.row}>
        <NeonButton
          small
          variant={settings.sound ? 'primary' : 'ghost'}
          title={settings.sound ? 'Son : ON' : 'Son : OFF'}
          accessibilityLabel={settings.sound ? 'Couper les effets sonores' : 'Activer les effets sonores'}
          onPress={() => void updateSettings({ sound: !settings.sound })}
        />
        <NeonButton
          small
          variant={settings.music ? 'primary' : 'ghost'}
          title={settings.music ? 'Musique : ON' : 'Musique : OFF'}
          accessibilityLabel={settings.music ? 'Couper la musique' : 'Activer la musique'}
          onPress={() => void updateSettings({ music: !settings.music })}
        />
      </View>
      <View style={styles.row}>
        <NeonButton title="Reprendre" accessibilityLabel="Reprendre la partie" onPress={onResume} />
        <NeonButton
          title="Recommencer"
          variant="warn"
          accessibilityLabel="Recommencer le niveau depuis le début"
          onPress={onRestart}
        />
        <NeonButton title="Quitter" variant="ghost" accessibilityLabel="Quitter et revenir à l'accueil" onPress={onQuit} />
      </View>
      <CoinGeckoAttribution />
    </View>
  )
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    gap: sizes.pad,
    paddingHorizontal: sizes.pad,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.pixel,
    fontSize: sizes.pixel.xl,
    letterSpacing: 2,
    textAlign: 'center',
  },
  summary: {
    color: colors.textDim,
    fontSize: sizes.font.sm,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: sizes.gap,
  },
})
