import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { CoinGeckoAttribution } from '@/components/legal'
import { NeonButton } from '@/components/neon-button'
import { PixelTitle } from '@/components/pixel-title'
import { playSfx } from '@/src/audio/sound'
import { pauseStats, pauseSummary, waveProgress, type Hud } from '@/src/game/hud'
import { haptic } from '@/src/render/haptics'
import { getSettings, subscribeSettings, updateSettings, type Settings } from '@/src/settings'
import { colors, fonts, scaledFont, sizes, space, themeColor } from '@/src/theme'

interface Props {
  hud: Hud
  levelTitle?: string
  onResume: () => void
  onRestart: () => void
  onQuit: () => void
}

/**
 * Menu de pause en jeu : panneau arcade, statistiques de la partie, jauge de vague,
 * raccourcis Son / Musique / Vibrations, Reprendre, Recommencer, Quitter.
 * Affichage et réglages uniquement : ne touche pas au moteur ni au score.
 */
export function PauseOverlay({ hud, levelTitle, onResume, onRestart, onQuit }: Props) {
  const [settings, setSettings] = useState<Settings>(getSettings)
  useEffect(() => subscribeSettings(setSettings), [])

  const stats = pauseStats(hud)
  const progressPct = Math.round(waveProgress(hud) * 100)
  const accentColor = hud.bossOnField ? themeColor('boss', settings.colorblind) : themeColor('accent', settings.colorblind)
  const subFont = scaledFont(sizes.font.xs, settings.textSize)
  const valFont = scaledFont(sizes.font.md, settings.textSize)

  function toggleSound() {
    const next = !settings.sound
    void updateSettings({ sound: next })
    if (next) playSfx('click')
  }

  function toggleMusic() {
    void updateSettings({ music: !settings.music })
  }

  function toggleHaptics() {
    const next = !settings.haptics
    void updateSettings({ haptics: next })
    if (next) haptic.test()
  }

  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <View style={styles.card}>
        <View style={styles.header}>
          <PixelTitle size="lg" color={hud.bossOnField ? 'warn' : 'accent'}>
            PAUSE
          </PixelTitle>
          {levelTitle ? (
            <Text style={[styles.subtitle, { fontSize: subFont }]} numberOfLines={1}>
              {levelTitle}
              {hud.bossOnField ? ' · BOSS ACTIF' : ''}
            </Text>
          ) : null}
        </View>

        <View style={styles.statsWrap} accessible accessibilityLabel={pauseSummary(hud)}>
          <View style={styles.statsRow}>
            {stats.map((s) => {
              const tone = themeColor(s.tone, settings.colorblind)
              return (
                <View key={s.id} style={[styles.statCard, { borderTopColor: tone }]}>
                  <Text style={styles.statLabel} numberOfLines={1}>
                    {s.label}
                  </Text>
                  <Text style={[styles.statValue, { color: tone, fontSize: valFont }]} numberOfLines={1}>
                    {s.value}
                  </Text>
                </View>
              )
            })}
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressPct}%`, backgroundColor: accentColor }]} />
          </View>
        </View>

        <View style={styles.row}>
          <NeonButton
            small
            variant={settings.sound ? 'primary' : 'ghost'}
            title={settings.sound ? 'Son : ON' : 'Son : OFF'}
            accessibilityLabel={settings.sound ? 'Couper les effets sonores' : 'Activer les effets sonores'}
            onPress={toggleSound}
          />
          <NeonButton
            small
            variant={settings.music ? 'primary' : 'ghost'}
            title={settings.music ? 'Musique : ON' : 'Musique : OFF'}
            accessibilityLabel={settings.music ? 'Couper la musique' : 'Activer la musique'}
            onPress={toggleMusic}
          />
          <NeonButton
            small
            variant={settings.haptics ? 'primary' : 'ghost'}
            title={settings.haptics ? 'Vibreur : ON' : 'Vibreur : OFF'}
            accessibilityLabel={settings.haptics ? 'Couper les vibrations' : 'Activer les vibrations'}
            onPress={toggleHaptics}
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
    </View>
  )
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  card: {
    width: '94%',
    maxWidth: 580,
    backgroundColor: colors.panel,
    borderWidth: sizes.border,
    borderColor: colors.panelBorder,
    borderRadius: sizes.radius,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    alignItems: 'center',
    gap: space.md,
  },
  header: {
    alignItems: 'center',
    gap: space.xs,
  },
  subtitle: {
    color: colors.textDim,
    textAlign: 'center',
  },
  statsWrap: {
    width: '100%',
    gap: space.xs,
  },
  statsRow: {
    flexDirection: 'row',
    gap: space.sm,
    width: '100%',
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderTopWidth: 2,
    borderRadius: sizes.radius - 2,
    paddingVertical: space.xs + 2,
    paddingHorizontal: space.xs,
    alignItems: 'center',
    gap: 2,
  },
  statLabel: {
    color: colors.textDim,
    fontFamily: fonts.pixel,
    fontSize: 8,
    letterSpacing: 0.5,
  },
  statValue: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    width: '100%',
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.bg,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.sm,
  },
})
