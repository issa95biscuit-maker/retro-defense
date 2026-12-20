import { useRouter } from 'expo-router'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { ellipsify } from '@/src/wallet-format'
import { useCallback, useEffect, useState } from 'react'
import { FlatList, Platform, StyleSheet, Text, View } from 'react-native'
import { CoinGeckoAttribution, Disclaimer } from '@/components/legal'
import { NeonButton } from '@/components/neon-button'
import { Panel } from '@/components/panel'
import { PixelTitle } from '@/components/pixel-title'
import { Screen } from '@/components/screen'
import { StateView } from '@/components/state-view'
import Animated, { FlipInXUp } from 'react-native-reanimated'
import { fetchLeaderboard, utcToday, type LeaderboardResult } from '@/src/api/proxy'
import { getSettings, subscribeSettings } from '@/src/settings'
import { colors, fonts, scaledFont, sizes, space } from '@/src/theme'

const RANK_COLOR = [colors.gold, colors.silver, colors.bronze]

/** Classement du jour (top 50, meilleur score par wallet) : podium doré / argent / bronze, ligne « vous » mise en avant. */
export default function LeaderboardScreen() {
  const router = useRouter()
  const { account } = useMobileWallet()
  const me = account ? account.address.toBase58() : null
  const [date] = useState(utcToday)
  const [res, setRes] = useState<LeaderboardResult | null>(null)
  const [textSize, setTextSize] = useState(() => getSettings().textSize)
  useEffect(() => subscribeSettings((s) => setTextSize(s.textSize)), [])
  const smFont = { fontSize: scaledFont(sizes.font.sm, textSize) }
  const mdFont = { fontSize: scaledFont(sizes.font.md, textSize) }

  useEffect(() => {
    let alive = true
    void fetchLeaderboard(date).then((r) => alive && setRes(r))
    return () => {
      alive = false
    }
  }, [date])
  const retry = useCallback(() => {
    setRes(null)
    void fetchLeaderboard(date).then(setRes)
  }, [date])

  const myRow = res && res.kind === 'ok' && me ? res.top.find((r) => r.wallet === me) : undefined

  return (
    <Screen scroll={false}>
      <View style={styles.row}>
        <View style={styles.side}>
          <PixelTitle size="lg">CLASSEMENT</PixelTitle>
          <Text style={[styles.dim, smFont]}>Jour (UTC) : {date}</Text>
          {Platform.OS !== 'web' ? (
            <Text style={[styles.dim, smFont]}>{me ? 'Votre wallet : ' + ellipsify(me) : 'Wallet non connecté'}</Text>
          ) : (
            <Text style={[styles.dim, smFont]}>Démo web : classement en lecture seule.</Text>
          )}
          {myRow ? (
            <Text style={styles.mineRank} accessibilityLabel={'Votre rang : ' + myRow.rank}>
              VOTRE RANG #{myRow.rank}
            </Text>
          ) : null}
          <NeonButton
            title="RETOUR"
            variant="ghost"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          />
          <View style={styles.footer}>
            <Disclaimer />
            <CoinGeckoAttribution />
          </View>
        </View>
        <Panel title="TOP 50" tone="gold" style={styles.list}>
          {res === null ? (
            <StateView kind="loading" message="Lecture du classement" />
          ) : res.kind === 'unavailable' ? (
            <StateView
              kind="offline"
              title="CLASSEMENT INDISPONIBLE"
              message="Serveur injoignable ou classement momentanément coupé (n/d). Tes scores restent jouables hors ligne."
              onRetry={retry}
            />
          ) : res.top.length === 0 ? (
            <StateView kind="empty" title="PERSONNE ENCORE" message="Aucun score aujourd’hui. Sois le premier !" />
          ) : (
            <FlatList
              data={res.top}
              keyExtractor={(r) => r.wallet}
              renderItem={({ item, index }) => {
                const mine = item.wallet === me
                const medal = item.rank >= 1 && item.rank <= 3 ? RANK_COLOR[item.rank - 1] : null
                return (
                  <Animated.View
                    entering={FlipInXUp.delay(
                      Math.min(index, sizes.ui3d.rowStaggerMax) * sizes.ui3d.rowStaggerMs,
                    ).duration(sizes.ui3d.flipMs)}
                    style={[styles.line, mine && styles.mine]}
                    accessible
                    accessibilityLabel={`Rang ${item.rank}, ${mine ? 'vous' : ellipsify(item.wallet)}, ${item.score} points`}
                  >
                    <Text style={[styles.rank, { color: medal ?? colors.textDim }]}>#{item.rank}</Text>
                    <Text style={[styles.wallet, mdFont, mine && styles.mineText]} numberOfLines={1}>
                      {ellipsify(item.wallet)}
                      {mine ? '  (vous)' : ''}
                    </Text>
                    <Text style={[styles.score, medal ? { color: medal } : null]}>{item.score}</Text>
                  </Animated.View>
                )
              }}
            />
          )}
        </Panel>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row', gap: space.xl },
  side: { width: 240, gap: space.md },
  footer: { marginTop: 'auto', gap: space.xs },
  list: { flex: 1 },
  dim: { color: colors.textDim, fontSize: sizes.font.sm },
  mineRank: { color: colors.magenta, fontFamily: fonts.pixel, fontSize: sizes.pixel.sm },
  line: {
    flexDirection: 'row',
    gap: space.md,
    paddingVertical: space.xs,
    paddingHorizontal: space.xs,
    alignItems: 'center',
  },
  rank: { fontFamily: fonts.pixel, fontSize: sizes.pixel.sm, width: 64 },
  wallet: { color: colors.text, fontSize: sizes.font.md, flex: 1 },
  score: { color: colors.accent, fontFamily: fonts.pixel, fontSize: sizes.pixel.sm },
  mine: {
    backgroundColor: colors.mineRow,
    borderWidth: 1,
    borderColor: colors.magenta,
    borderRadius: sizes.radius / 2,
  },
  mineText: { color: colors.warn, fontWeight: '800' },
})
