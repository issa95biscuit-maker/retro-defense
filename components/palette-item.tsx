import { Animated, Pressable, StyleSheet, Text, View } from 'react-native'
import { GAME_CONFIG } from '@/src/game/config'
import { energyBarInfo, paletteItemState } from '@/src/game/hud'
import type { RobotType } from '@/src/game/types'
import { ROBOT_NAMES, type LevelLabels } from '@/src/game/view'
import { RobotIcon } from '@/src/render/RobotIcon'
import { getSettings } from '@/src/settings'
import { colors, fonts, scaledFont, sizes, space, themeColor } from '@/src/theme'

const G = sizes.game
const PALETTE_ORDER: readonly RobotType[] = ['generator', 'laser', 'shield']

interface EnergyCardProps {
  energy: number
  /** Secousse horizontale sur refus par manque d'énergie. */
  shake: Animated.Value
  /** 0..1 : éclair de refus sur le bloc énergie. */
  flash: Animated.Value
}

/** Bloc énergie arcade en haut de la palette : compteur, pastilles des robots achetables et jauge. Affichage seul. */
export function EnergyCard({ energy, shake, flash }: EnergyCardProps) {
  const { colorblind: cb, textSize } = getSettings()
  const info = energyBarInfo(energy)
  const dangerCol = themeColor('danger', cb)
  const accentCol = info.low ? dangerCol : colors.generator
  const labelFont = scaledFont(9, textSize)
  const valueFont = scaledFont(sizes.pixel.md, textSize)

  return (
    <Animated.View
      style={[
        styles.energyCard,
        { borderColor: info.low ? colors.panelBorder : colors.generator },
        { transform: [{ translateX: shake }] },
      ]}
      accessibilityLabel={`Énergie ${energy}${info.low ? ', insuffisante pour poser un robot' : ''}`}
    >
      <View pointerEvents="none" style={[styles.accentStripe, { backgroundColor: accentCol }]} />
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: dangerCol,
            borderRadius: sizes.radius,
            opacity: flash.interpolate({ inputRange: [0, 1], outputRange: [0, G.paletteDenyFlashAlpha] }),
          },
        ]}
      />
      <View style={styles.energyHeader}>
        <Text style={[styles.energyLabel, { fontSize: labelFont }]} numberOfLines={1}>
          ÉNERGIE
        </Text>
        <View style={styles.energyDots} pointerEvents="none">
          {PALETTE_ORDER.map((r) => (
            <View
              key={r}
              style={[
                styles.energyDot,
                { backgroundColor: info.affordable[r] ? colors[r] : colors.panelBorder },
              ]}
            />
          ))}
        </View>
      </View>
      <Text
        style={[styles.energyValue, { color: accentCol, fontSize: valueFont }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
      >
        ⚡ {energy}
      </Text>
      <View pointerEvents="none" style={styles.energyCardBarTrack}>
        <View
          style={[
            styles.energyBarFill,
            { width: `${Math.round(info.progressToNext * 100)}%`, backgroundColor: accentCol },
          ]}
        />
      </View>
    </Animated.View>
  )
}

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

/** Un bouton de la palette : nom, coût, déficit, pictogramme, bonus du jour, jauge d'énergie, voile de recharge. Affichage seulement. */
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
  const state = paletteItemState({ energy, cost: cfg.cost, cooldown: cd })
  const poor = state.deficit > 0
  const { colorblind: cb, textSize } = getSettings()
  const dangerCol = themeColor('danger', cb)
  const upCol = themeColor('up', cb)
  const nameFont = scaledFont(G.paletteNameFont, textSize)
  const textFont = scaledFont(G.paletteTextFont, textSize)
  const chipFont = scaledFont(sizes.font.xs, textSize)
  const cdFont = scaledFont(sizes.pixel.xs, textSize)

  return (
    <Animated.View style={denyShake ? { transform: [{ translateX: denyShake }] } : undefined}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${ROBOT_NAMES[r]}, coût ${cfg.cost} énergie${poor ? `, énergie insuffisante, manque ${state.deficit}` : ''}${cd > 0 ? ', recharge en cours' : ''}`}
        accessibilityState={{ selected: sel }}
        onPress={() => onSelect(r)}
        style={[
          styles.item,
          { borderColor: sel ? colors.selected : colors[r] },
          sel && styles.itemSel,
          poor && { opacity: G.paletteNotReadyOpacity },
        ]}
      >
        <View
          pointerEvents="none"
          style={[styles.accentStripe, { backgroundColor: sel ? colors.selected : colors[r] }]}
        />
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
        <View style={styles.headerRow}>
          <Text
            style={[styles.itemName, { color: colors[r], fontSize: nameFont }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.82}
          >
            {ROBOT_NAMES[r].toUpperCase()}
          </Text>
          {sel ? (
            <Text style={styles.activeMarker} pointerEvents="none">
              ▶
            </Text>
          ) : null}
        </View>
        <View style={styles.itemRow}>
          <View style={styles.costGroup}>
            <Text
              style={[styles.itemCost, { fontSize: textFont }, poor && { color: dangerCol }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              ⚡ {cfg.cost}
            </Text>
            {state.deficitLabel ? (
              <View style={[styles.deficitChip, { borderColor: dangerCol }]}>
                <Text style={[styles.deficitText, { color: dangerCol, fontSize: chipFont }]} numberOfLines={1}>
                  {state.deficitLabel}
                </Text>
              </View>
            ) : null}
          </View>
          <View style={[styles.iconBadge, { borderColor: sel ? colors.selected : colors.panelBorder }]}>
            <RobotIcon type={r} size={G.paletteIconSize} />
          </View>
        </View>
        {bonus ? (
          <Text
            style={[styles.itemBonus, { color: upCol, fontSize: textFont }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.82}
          >
            ▲ {bonus.symbol} {bonus.pct}
          </Text>
        ) : null}
        {poor ? (
          <View pointerEvents="none" style={styles.energyBarTrack}>
            <View
              style={[
                styles.energyBarFill,
                { width: `${Math.round(state.progress * 100)}%`, backgroundColor: colors[r] },
              ]}
            />
          </View>
        ) : null}
        {state.cooldownLabel ? (
          <View
            pointerEvents="none"
            style={[
              styles.cooldown,
              {
                height: `${Math.min((cd / (cfg.cooldownSec * 10)) * 100, 100)}%`,
                borderTopColor: colors[r],
              },
            ]}
          >
            <Text style={[styles.cooldownText, { fontSize: cdFont }]}>{state.cooldownLabel}</Text>
          </View>
        ) : null}
      </Pressable>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  energyCard: {
    borderWidth: 1,
    borderRadius: sizes.radius,
    backgroundColor: colors.panel,
    paddingLeft: sizes.gap + 2,
    paddingRight: space.sm,
    paddingTop: space.xs,
    paddingBottom: space.xs + 2,
    gap: 2,
    overflow: 'hidden',
  },
  energyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.xs,
  },
  energyLabel: {
    color: colors.textDim,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  energyDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  energyDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  energyValue: {
    color: colors.generator,
    fontFamily: fonts.pixel,
    fontSize: sizes.pixel.md,
  },
  energyCardBarTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 2,
    backgroundColor: colors.hpBack,
  },
  accentStripe: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
  },
  item: {
    height: G.paletteItemHeight,
    borderWidth: 1,
    borderRadius: sizes.radius,
    backgroundColor: colors.panel,
    paddingLeft: sizes.gap + 1,
    paddingRight: space.sm,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  itemSel: { borderWidth: 2, backgroundColor: colors.selectedBg },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
  },
  itemName: {
    fontSize: G.paletteNameFont,
    fontWeight: '800',
    letterSpacing: G.paletteNameLetterSpacing,
    flexShrink: 1,
  },
  activeMarker: {
    color: colors.selected,
    fontSize: 10,
    fontWeight: '800',
  },
  itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  costGroup: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  itemCost: { color: colors.text, fontSize: G.paletteTextFont, fontWeight: '700' },
  deficitChip: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 3,
    backgroundColor: colors.bg,
  },
  deficitText: { fontWeight: '700', lineHeight: 13 },
  iconBadge: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderRadius: 6,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBonus: { color: colors.up, fontSize: G.paletteTextFont, fontWeight: '700' },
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
    borderTopWidth: 1,
    backgroundColor: colors.cooldownMask,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cooldownText: { color: colors.text, fontFamily: fonts.pixel, fontSize: sizes.pixel.xs },
})
