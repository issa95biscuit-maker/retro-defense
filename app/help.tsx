import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { NeonButton } from '@/components/neon-button'
import { Panel } from '@/components/panel'
import { PixelTitle } from '@/components/pixel-title'
import { Screen } from '@/components/screen'
import { GAME_CONFIG } from '@/src/game/config'
import { HELP_ALIENS, HELP_CARDS, HELP_ROBOTS, helpToneColor, markHelpSeen } from '@/src/help'
import { RobotIcon } from '@/src/render/RobotIcon'
import { getSettings, subscribeSettings } from '@/src/settings'
import { colors, fonts, scaledFont, sizes, space } from '@/src/theme'

const CARD_ROWS = [HELP_CARDS.slice(0, 2), HELP_CARDS.slice(2, 4)] as const

/** « Comment jouer » : fiches robots, 4 étapes en grille 2×2 et légende des aliens. Ouverte une fois au 1er lancement. */
export default function HelpScreen() {
  const router = useRouter()
  const [st, setSt] = useState(getSettings)
  useEffect(() => subscribeSettings(setSt), [])
  useEffect(() => {
    void markHelpSeen()
  }, [])
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'))
  const fontSize = scaledFont(sizes.font.md, st.textSize)
  const smFont = scaledFont(sizes.font.sm, st.textSize)
  const lineHeight = Math.round(fontSize * 1.35)
  return (
    <Screen>
      <View style={styles.header}>
        <PixelTitle size="lg">COMMENT JOUER</PixelTitle>
        <View style={styles.badge}>
          <Text style={styles.badgeTxt}>
            GRILLE {GAME_CONFIG.grid.lanes}×{GAME_CONFIG.grid.cols} · ROBOTS VS ALIENS
          </Text>
        </View>
      </View>

      <Panel title="TES ROBOTS" tone="accent">
        <View style={styles.row}>
          {HELP_ROBOTS.map((r) => {
            const tint = helpToneColor(r.colorKey, st.colorblind)
            return (
              <View key={r.type} style={[styles.robotCard, { borderColor: tint }]}>
                <View style={styles.robotTop}>
                  <RobotIcon type={r.type} size={26} />
                  <View style={styles.robotHead}>
                    <Text style={[styles.robotName, { fontSize }]}>{r.name}</Text>
                    <Text style={[styles.cost, { color: tint, fontSize: smFont }]}>⚡ {r.cost}</Text>
                  </View>
                </View>
                <Text style={[styles.dim, { fontSize: smFont }]}>{r.role}</Text>
              </View>
            )
          })}
        </View>
      </Panel>

      <View style={styles.grid}>
        {CARD_ROWS.map((row, i) => (
          <View key={i} style={styles.row}>
            {row.map((c) => {
              const accent = helpToneColor(c.tone, st.colorblind)
              return (
                <Panel
                  key={c.title}
                  title={c.title}
                  tone={c.tone}
                  style={[styles.card, { borderLeftWidth: sizes.border * 2, borderLeftColor: accent }]}
                >
                  <Text style={[styles.txt, { fontSize, lineHeight }]}>{c.body}</Text>
                </Panel>
              )
            })}
          </View>
        ))}
      </View>

      <Panel title="LES ALIENS" tone="warn">
        <View style={styles.alienRow}>
          {HELP_ALIENS.map((a) => {
            const tint = helpToneColor(a.colorKey, st.colorblind)
            return (
              <View key={a.id} style={[styles.alienChip, { borderColor: tint }]}>
                <Text style={[styles.alienSym, { color: tint, fontSize }]}>{a.symbol}</Text>
                <View style={styles.alienInfo}>
                  <Text style={[styles.alienName, { fontSize: smFont }]}>{a.name}</Text>
                  <Text style={[styles.dim, { fontSize: smFont }]}>{a.trait}</Text>
                </View>
              </View>
            )
          })}
        </View>
      </Panel>

      <NeonButton title="C’EST PARTI" accessibilityLabel="Fermer l’aide" onPress={back} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: space.sm },
  badge: {
    borderWidth: sizes.border,
    borderColor: colors.panelBorder,
    borderRadius: sizes.radius,
    backgroundColor: colors.panel,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  badgeTxt: { color: colors.accent, fontFamily: fonts.pixel, fontSize: sizes.pixel.xs },
  grid: { gap: space.md },
  row: { flexDirection: 'row', gap: space.md },
  card: { flex: 1 },
  robotCard: {
    flex: 1,
    backgroundColor: colors.lane,
    borderWidth: sizes.border,
    borderRadius: sizes.radius,
    padding: space.md,
    gap: space.xs,
  },
  robotTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  robotHead: { flex: 1, gap: 2 },
  robotName: { color: colors.text, fontWeight: '700' },
  cost: { fontWeight: '700' },
  alienRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  alienChip: {
    flex: 1,
    minWidth: 140,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.lane,
    borderWidth: sizes.border,
    borderRadius: sizes.radius,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  alienSym: { fontWeight: '800' },
  alienInfo: { flex: 1 },
  alienName: { color: colors.text, fontWeight: '700' },
  txt: { color: colors.text, fontSize: sizes.font.md },
  dim: { color: colors.textDim, fontSize: sizes.font.sm },
})
