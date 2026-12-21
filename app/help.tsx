import { useEffect, useMemo, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { NeonButton } from '@/components/neon-button'
import { Panel } from '@/components/panel'
import { PixelTitle } from '@/components/pixel-title'
import { Screen } from '@/components/screen'
import {
  HELP_ALIENS,
  HELP_CARDS,
  HELP_CONTROLS,
  HELP_ROBOTS,
  helpSummaryPills,
  helpToneColor,
  markHelpSeen,
} from '@/src/help'
import { RobotIcon } from '@/src/render/RobotIcon'
import { getSettings, subscribeSettings } from '@/src/settings'
import { colors, fonts, scaledFont, sizes, space } from '@/src/theme'

const CARD_ROWS = [HELP_CARDS.slice(0, 2), HELP_CARDS.slice(2, 4)] as const

/** « Comment jouer » : pastilles méta, fiches robots détaillées, 4 étapes, légende des aliens et contrôles rapides. */
export default function HelpScreen() {
  const router = useRouter()
  const [st, setSt] = useState(getSettings)
  useEffect(() => subscribeSettings(setSt), [])
  useEffect(() => {
    void markHelpSeen()
  }, [])
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'))
  const startTraining = () =>
    router.replace({ pathname: '/game', params: { mode: 'training', run: String(Date.now()) } })
  const pills = useMemo(() => helpSummaryPills(st.colorblind), [st.colorblind])
  const fontSize = scaledFont(sizes.font.md, st.textSize)
  const smFont = scaledFont(sizes.font.sm, st.textSize)
  const xsFont = scaledFont(sizes.font.xs, st.textSize)
  const lineHeight = Math.round(fontSize * 1.35)

  return (
    <Screen>
      <View style={styles.header}>
        <PixelTitle size="lg">COMMENT JOUER</PixelTitle>
        <View style={styles.metaPills} accessibilityLabel="Résumé des règles">
          {pills.map((p) => {
            const c = helpToneColor(p.tone, st.colorblind)
            return (
              <View key={p.id} style={[styles.metaPill, { borderColor: c }]}>
                <Text style={[styles.metaPillTxt, { color: c, fontSize: xsFont }]}>{p.label}</Text>
              </View>
            )
          })}
        </View>
      </View>

      <Panel title="TES ROBOTS" tone="accent">
        <View style={styles.row}>
          {HELP_ROBOTS.map((r) => {
            const tint = helpToneColor(r.colorKey, st.colorblind)
            return (
              <View
                key={r.type}
                style={[styles.robotCard, { borderColor: colors.panelBorder, borderLeftColor: tint }]}
              >
                <View style={styles.robotTop}>
                  <View style={[styles.robotIconBox, { borderColor: tint }]}>
                    <RobotIcon type={r.type} size={24} />
                  </View>
                  <Text style={[styles.robotName, { fontSize }]} numberOfLines={1}>
                    {r.name}
                  </Text>
                  <View style={[styles.costPill, { borderColor: tint }]}>
                    <Text style={[styles.cost, { color: tint, fontSize: xsFont }]}>⚡ {r.cost}</Text>
                  </View>
                </View>
                <Text style={[styles.dim, { fontSize: smFont }]}>{r.role}</Text>
                <View style={styles.statRow}>
                  <Text style={[styles.statTag, { fontSize: xsFont }]}>{r.hp} PV</Text>
                  <Text style={[styles.statTag, { fontSize: xsFont }]}>⏱ {r.cooldownSec} s</Text>
                  <Text style={[styles.statTag, { fontSize: xsFont }]}>↺ +{r.refund} ⚡</Text>
                </View>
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
                  style={[styles.card, { borderLeftWidth: sizes.border * 2, borderLeftColor: accent }]}
                >
                  <View style={styles.stepHead}>
                    <View style={[styles.stepBadge, { borderColor: accent }]}>
                      <Text style={[styles.stepNum, { color: accent }]}>{c.step}</Text>
                    </View>
                    <Text style={[styles.stepIcon, { color: accent, fontSize }]}>{c.icon}</Text>
                    <Text accessibilityRole="header" style={[styles.stepTitle, { color: accent }]}>
                      {c.title}
                    </Text>
                  </View>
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
              <View
                key={a.id}
                style={[styles.alienChip, { borderColor: colors.panelBorder, borderLeftColor: tint }]}
              >
                <View style={[styles.alienBadge, { borderColor: tint }]}>
                  <Text style={[styles.alienSym, { color: tint, fontSize }]}>{a.symbol}</Text>
                </View>
                <View style={styles.alienInfo}>
                  <View style={styles.alienTop}>
                    <Text style={[styles.alienName, { fontSize: smFont }]}>{a.name}</Text>
                    <Text style={[styles.alienHp, { color: tint, fontSize: xsFont }]}>{a.baseHp} PV</Text>
                  </View>
                  <Text style={[styles.dim, { fontSize: smFont }]}>{a.trait}</Text>
                </View>
              </View>
            )
          })}
        </View>
      </Panel>

      <Panel title="CONTRÔLES RAPIDES" tone="magenta">
        <View style={styles.ctrlRow}>
          {HELP_CONTROLS.map((ctrl) => {
            const tint = helpToneColor(ctrl.tone, st.colorblind)
            return (
              <View key={ctrl.id} style={styles.ctrlItem}>
                <View style={[styles.ctrlBadge, { borderColor: tint }]}>
                  <Text style={[styles.ctrlBadgeTxt, { color: tint, fontSize: xsFont }]}>{ctrl.badge}</Text>
                </View>
                <Text style={[styles.dim, { fontSize: smFont }]}>{ctrl.label}</Text>
              </View>
            )
          })}
        </View>
      </Panel>

      <View style={styles.actions}>
        <NeonButton
          title="C’EST PARTI"
          accessibilityLabel="Fermer l’aide"
          onPress={back}
          style={styles.actionBtn}
        />
        <NeonButton
          title="▶ ENTRAÎNEMENT"
          variant="ghost"
          accessibilityLabel="Lancer une partie d’entraînement"
          onPress={startTraining}
          style={styles.actionBtn}
        />
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: space.sm },
  metaPills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  metaPill: {
    borderWidth: sizes.border,
    borderRadius: sizes.radius,
    backgroundColor: colors.panel,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  metaPillTxt: { fontFamily: fonts.pixel, letterSpacing: 0.5 },
  grid: { gap: space.md },
  row: { flexDirection: 'row', gap: space.md },
  card: { flex: 1 },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginBottom: space.xs },
  stepBadge: {
    borderWidth: sizes.border,
    borderRadius: sizes.radius,
    backgroundColor: colors.lane,
    paddingHorizontal: space.xs,
    paddingVertical: 2,
  },
  stepNum: { fontFamily: fonts.pixel, fontSize: sizes.pixel.xs },
  stepIcon: { fontWeight: '800' },
  stepTitle: { flex: 1, fontFamily: fonts.pixel, fontSize: sizes.pixel.sm, letterSpacing: 0.8 },
  robotCard: {
    flex: 1,
    backgroundColor: colors.lane,
    borderWidth: sizes.border,
    borderLeftWidth: sizes.border * 2,
    borderRadius: sizes.radius,
    padding: space.md,
    gap: space.xs,
  },
  robotTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  robotIconBox: {
    borderWidth: sizes.border,
    borderRadius: sizes.radius,
    backgroundColor: colors.panel,
    padding: space.xs,
  },
  robotName: { flex: 1, color: colors.text, fontWeight: '700' },
  costPill: {
    borderWidth: sizes.border,
    borderRadius: sizes.radius,
    backgroundColor: colors.panel,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  cost: { fontWeight: '800' },
  statRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: 2 },
  statTag: {
    color: colors.textDim,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: sizes.radius,
    paddingHorizontal: space.xs,
    paddingVertical: 2,
    fontWeight: '600',
  },
  alienRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  alienChip: {
    flex: 1,
    minWidth: 160,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.lane,
    borderWidth: sizes.border,
    borderLeftWidth: sizes.border * 2,
    borderRadius: sizes.radius,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  alienBadge: {
    width: 30,
    height: 30,
    borderWidth: sizes.border,
    borderRadius: sizes.radius,
    backgroundColor: colors.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alienSym: { fontWeight: '800' },
  alienInfo: { flex: 1, gap: 2 },
  alienTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.xs },
  alienName: { color: colors.text, fontWeight: '700' },
  alienHp: { fontWeight: '700' },
  ctrlRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  ctrlItem: { flex: 1, minWidth: 170, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  ctrlBadge: {
    borderWidth: sizes.border,
    borderRadius: sizes.radius,
    backgroundColor: colors.lane,
    paddingHorizontal: space.sm,
    paddingVertical: 3,
  },
  ctrlBadgeTxt: { fontFamily: fonts.pixel, letterSpacing: 0.4 },
  actions: { flexDirection: 'row', gap: space.md },
  actionBtn: { flex: 1 },
  txt: { color: colors.text, fontSize: sizes.font.md },
  dim: { color: colors.textDim, fontSize: sizes.font.sm },
})
