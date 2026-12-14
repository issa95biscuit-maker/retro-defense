import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo } from 'react'
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CoinGeckoAttribution, Disclaimer } from '@/components/legal'
import { NeonButton } from '@/components/neon-button'
import { scoreBreakdown } from '@/src/game/view'
import { colors, sizes } from '@/src/theme'

const int = (v: string | string[] | undefined): number => {
  const n = Number(Array.isArray(v) ? v[0] : v)
  return Number.isFinite(n) ? n : 0
}

/** Résultats : détail du score, mention légale, Rejouer / Classement / Partager. */
export default function ResultsScreen() {
  const router = useRouter()
  const p = useLocalSearchParams<{
    mode?: string
    date?: string
    victory?: string
    kills?: string
    energy?: string
    cockpit?: string
    score?: string
    waves?: string
    totalWaves?: string
  }>()
  const victory = p.victory === '1'
  const mode = p.mode === 'daily' ? 'daily' : 'training'
  const date = typeof p.date === 'string' && p.date ? p.date : null
  const b = useMemo(
    () => scoreBreakdown({ kills: int(p.kills), energy: int(p.energy), victory, cockpitPoints: int(p.cockpit) }),
    [p.kills, p.energy, p.cockpit, victory],
  )

  async function share() {
    const where = mode === 'daily' ? `niveau du jour ${date ?? 'n/d'}` : 'entraînement'
    const message =
      `RETRO Defense — ${where} : ${b.total} points (${b.kills} aliens éliminés${victory ? ', victoire' : ''}). ` +
      `Robots contre aliens, vagues générées par le marché Solana. Data by CoinGecko.`
    try {
      await Share.share({ message })
    } catch {
      // partage annulé
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.row}>
        <View style={styles.col}>
          <Text style={[styles.title, { color: victory ? colors.accent : colors.danger }]}>
            {victory ? 'VICTOIRE' : 'DÉFAITE'}
          </Text>
          <Text style={styles.dim}>
            {mode === 'daily' ? `Niveau du jour ${date ?? 'n/d'} (UTC)` : 'Entraînement'} · vagues {int(p.waves)}/
            {int(p.totalWaves)}
          </Text>
          <Text style={styles.total}>{b.total} pts</Text>
          <NeonButton
            title="Rejouer"
            onPress={() => router.replace({ pathname: '/game', params: { mode, run: String(Date.now()) } })}
          />
          <NeonButton title="Classement" variant="ghost" onPress={() => router.push('/leaderboard')} />
          <NeonButton title="Partager" variant="ghost" onPress={() => void share()} />
          <NeonButton title="Accueil" variant="ghost" onPress={() => router.replace('/')} />
        </View>
        <View style={[styles.col, styles.panel]}>
          <Text style={styles.h2}>Détail du score</Text>
          <Line label={`Aliens éliminés (${b.kills} × 10)`} value={b.killPoints} />
          <Line label="Énergie restante" value={b.energy} />
          <Line label="Bonus victoire" value={b.victoryPoints} />
          <Line label="Points Cockpit" value={b.cockpitPoints} />
          <View style={styles.sep} />
          <Line label="Total" value={b.total} strong />
          {mode === 'training' ? (
            <Text style={styles.dim}>Entraînement : score non classé.</Text>
          ) : (
            <Text style={styles.dim}>Score signé avec le wallet et envoi au classement : bientôt.</Text>
          )}
          <Disclaimer style={styles.disclaimer} />
          <CoinGeckoAttribution />
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

function Line({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <View style={styles.line}>
      <Text style={[styles.txt, strong && styles.strong]}>{label}</Text>
      <Text style={[styles.txt, strong && styles.strong]}>{value}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  row: { flexDirection: 'row', gap: sizes.gap * 2, padding: sizes.pad * 2 },
  col: { flex: 1, gap: sizes.gap },
  panel: {
    backgroundColor: colors.panel,
    borderColor: colors.panelBorder,
    borderWidth: 1,
    borderRadius: sizes.radius,
    padding: sizes.pad,
  },
  title: { fontSize: sizes.font.xxl, fontWeight: '900', letterSpacing: 3 },
  total: { color: colors.warn, fontSize: sizes.font.xl, fontWeight: '800' },
  h2: { color: colors.text, fontSize: sizes.font.lg, fontWeight: '700' },
  txt: { color: colors.text, fontSize: sizes.font.md },
  strong: { fontWeight: '800', color: colors.accent },
  dim: { color: colors.textDim, fontSize: sizes.font.sm },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  sep: { height: 1, backgroundColor: colors.panelBorder },
  disclaimer: { marginTop: sizes.gap },
})
