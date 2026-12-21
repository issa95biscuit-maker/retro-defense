import { Animated, Pressable, StyleSheet, Text, View } from 'react-native'
import { GAME_CONFIG } from '@/src/game/config'
import { energyDeficit, energyProgress } from '@/src/game/hud'
import type { RobotType } from '@/src/game/types'
import { ROBOT_NAMES, type LevelLabels } from '@/src/game/view'
import { RobotIcon } from '@/src/render/RobotIcon'
import { getSettings } from '@/src/settings'
import { colors, fonts, scaledFont, sizes, themeColor } from '@/src/theme'

const G = sizes.game

interface Props {
  robot: RobotType
  energy: number
  /** Recharge restante, en dixièmes de seconde. */
  cooldown: number
  selected: boolean
  bonus: LevelLabels['robots'][RobotType]
  /** 0..1 : éclat quand le robot redevient posable (animé par l'écran de jeu). */
  flash: Animated.Value
  /** Décalage horizontal (px) sur refus de pose (énergie manquante ou recharge). */
  denyShake?: Animated.Value
  /** 0..1 : éclair rouge/daltonien sur refus de pose. */
  denyFlash?: Animated.Value
  onSelect: (robot: RobotType) => void
}

/** Un bouton de la palette : nom, coût, pictogramme, bonus du jour, jauge d'énergie, voile de recharge. Affichage seulement. */
export function PaletteItem({
  robot: r,
  energy,
  cooldown: cd,
  selected: sel,
  bonus,
  flash,
  denyShake,
  denyFlash,
  onSelect,
}: Props) {
  const cfg = GAME_CONFIG.robots[r]
  const poor = energy < cfg.cost
  const progress = poor ? energyProgress(energy, cfg.cost) : 1
  const deficit = poor ? energyDeficit(energy, cfg.cost) : 0
  const { colorblind: cb, textSize } = getSettings()
  const dangerCol = themeColor('danger', cb)
  const upCol = themeColor('up', cb)
  const nameFont = scaledFont(G.paletteNameFont, textSize)
  const textFont = scaledFont(G.paletteTextFont, textSize)
  const cdFont = scaledFont(sizes.pixel.xs, textSize)
  return (
    <Animated.View style={denyShake ? { transform: [{ translateX: denyShake }] } : undefined}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${ROBOT_NAMES[r]}, coût ${cfg.cost} énergie${poor ? `, énergie insuffisante, manque ${deficit}` : ''}${cd > 0 ? ', recharge en cours' : ''}`}
        accessibilityState={{ selected: sel }}
        onPress={() => onSelect(r)}
        style={[
          styles.item,
          { borderColor: sel ? colors.selected : colors[r] },
          sel && styles.itemSel,
          poor && { opacity: G.paletteNotReadyOpacity },
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: colors[r],
              borderRadius: sizes.radius,
              opacity: flash.interpolate({ inputRange: [0, 1], outputRange: [0, G.paletteReadyFlashAlpha] }),
            },
          ]}
        />
        {denyFlash ? (
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: dangerCol,
                borderRadius: sizes.radius,
                opacity: denyFlash.interpolate({ inputRange: [0, 1], outputRange: [0, G.paletteDenyFlashAlpha] }),
              },
            ]}
          />
        ) : null}
        <Text
          style={[styles.itemName, { color: colors[r], fontSize: nameFont }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
        >
          {ROBOT_NAMES[r].toUpperCase()}
        </Text>
        <View style={styles.itemRow}>
          <Text
            style={[styles.itemCost, { fontSize: textFont }, poor && { color: dangerCol }]}
            numberOfLines={1}
          >
            ⚡ {cfg.cost}
          </Text>
          <RobotIcon type={r} size={G.paletteIconSize} />
        </View>
        {bonus ? (
          <Text
            style={[styles.itemBonus, { color: upCol, fontSize: textFont }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
          >
            {bonus.symbol} {bonus.pct}
          </Text>
        ) : null}
        {poor ? (
          <View pointerEvents="none" style={styles.energyBarTrack}>
            <View
              style={[
                styles.energyBarFill,
                { width: `${Math.round(progress * 100)}%`, backgroundColor: colors[r] },
              ]}
            />
          </View>
        ) : null}
        {cd > 0 ? (
          <View
            pointerEvents="none"
            style={[styles.cooldown, { height: `${Math.min((cd / (cfg.cooldownSec * 10)) * 100, 100)}%` }]}
          >
            <Text style={[styles.cooldownText, { fontSize: cdFont }]}>{(cd / 10).toFixed(1)}</Text>
          </View>
        ) : null}
      </Pressable>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  item: {
    height: G.paletteItemHeight,
    borderWidth: 1,
    borderRadius: sizes.radius,
    backgroundColor: colors.panel,
    paddingHorizontal: sizes.gap,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  itemSel: { borderWidth: 2, backgroundColor: colors.selectedBg },
  itemName: { fontSize: G.paletteNameFont, fontWeight: '800', letterSpacing: G.paletteNameLetterSpacing },
  itemCost: { color: colors.text, fontSize: G.paletteTextFont, fontWeight: '600' },
  itemBonus: { color: colors.up, fontSize: G.paletteTextFont },
  itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  energyBarTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: G.paletteEnergyBarHeight,
    backgroundColor: colors.hpBack,
  },
  energyBarFill: {
    height: '100%',
  },
  cooldown: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.cooldownMask,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cooldownText: { color: colors.text, fontFamily: fonts.pixel, fontSize: sizes.pixel.xs },
})
