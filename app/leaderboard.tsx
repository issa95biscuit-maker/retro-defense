import { useRouter } from 'expo-router'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { ellipsify } from '@/src/wallet-format'
import { useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CoinGeckoAttribution, Disclaimer } from '@/components/legal'
import { NeonButton } from '@/components/neon-button'
import { fetchLeaderboard, utcToday, type LeaderboardResult } from '@/src/api/proxy'
import { colors, sizes } from '@/src/theme'

/** Classement du jour (top 50, meilleur score par wallet). */
export default function LeaderboardScreen() {
  const router = useRouter()
  const { account } = useMobileWallet()
  const me = account ? account.address.toBase58() : null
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
          <Text style={styles.dim}>{me ? 'Votre wallet : ' + ellipsify(me) : 'Wallet non connecté'}</Text>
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
              renderItem={({ item }) => {
                const mine = item.wallet === me
                return (
                  <View style={[styles.line, mine && styles.mine]}>
                    <Text style={styles.rank}>#{item.rank}</Text>
                    <Text style={[styles.wallet, mine && styles.mineText]}>
                      {ellipsify(item.wallet)}
                      {mine ? '  (vous)' : ''}
                    </Text>
                    <Text style={styles.score}>{item.score}</Text>
                  </View>
                )
              }}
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
  mine: { backgroundColor: colors.mineRow, borderRadius: sizes.radius / 2, paddingHorizontal: sizes.gap / 2 },
  mineText: { color: colors.warn, fontWeight: '800' },
})
