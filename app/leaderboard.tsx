import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CoinGeckoAttribution, Disclaimer } from '@/components/legal'
import { NeonButton } from '@/components/neon-button'
import { fetchLeaderboard, utcToday, type LeaderboardResult } from '@/src/api/proxy'
import { colors, sizes } from '@/src/theme'

const short = (a: string) => (a.length > 10 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a)

/** Classement du jour (top 50, meilleur score par wallet). */
export default function LeaderboardScreen() {
  const router = useRouter()
  const [date] = useState(utcToday)
  const [res, setRes] = useState<LeaderboardResult | null>(null)

  useEffect(() => {
    let alive = true
    void fetchLeaderboard(date).then((r) => alive && setRes(r))
    return () => {
      alive = false
    }
  }, [date])

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.row}>
        <View style={styles.side}>
          <Text style={styles.title}>Classement</Text>
          <Text style={styles.dim}>Jour (UTC) : {date}</Text>
          <NeonButton
            title="Retour"
            variant="ghost"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          />
          <View style={styles.footer}>
            <Disclaimer />
            <CoinGeckoAttribution />
          </View>
        </View>
        <View style={[styles.panel, styles.list]}>
          {res === null ? (
            <ActivityIndicator color={colors.accent} />
          ) : res.kind === 'unavailable' ? (
            <Text style={{ color: colors.warn }}>Classement indisponible (n/d).</Text>
          ) : res.top.length === 0 ? (
            <Text style={styles.dim}>Aucun score aujourd’hui. Soyez le premier !</Text>
          ) : (
            <FlatList
              data={res.top}
              keyExtractor={(r) => r.wallet}
              renderItem={({ item }) => (
                <View style={styles.line}>
                  <Text style={styles.rank}>#{item.rank}</Text>
                  <Text style={styles.wallet}>{short(item.wallet)}</Text>
                  <Text style={styles.score}>{item.score}</Text>
                </View>
              )}
            />
          )}
        </View>
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  row: { flex: 1, flexDirection: 'row', gap: sizes.gap * 2, padding: sizes.pad * 2 },
  side: { width: 240, gap: sizes.gap },
  footer: { marginTop: 'auto', gap: sizes.gap / 2 },
  panel: {
    backgroundColor: colors.panel,
    borderColor: colors.panelBorder,
    borderWidth: 1,
    borderRadius: sizes.radius,
    padding: sizes.pad,
  },
  list: { flex: 1 },
  title: { color: colors.accent, fontSize: sizes.font.xl, fontWeight: '800' },
  dim: { color: colors.textDim, fontSize: sizes.font.sm },
  line: { flexDirection: 'row', gap: sizes.gap, paddingVertical: sizes.gap / 2 },
  rank: { color: colors.warn, fontSize: sizes.font.md, width: 48, fontWeight: '700' },
  wallet: { color: colors.text, fontSize: sizes.font.md, flex: 1 },
  score: { color: colors.accent, fontSize: sizes.font.md, fontWeight: '800' },
})
