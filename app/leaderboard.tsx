import { useRouter } from 'expo-router'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { ellipsify } from '@/src/wallet-format'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { FlatList, Platform, StyleSheet, Text, View } from 'react-native'
import { CoinGeckoAttribution, Disclaimer } from '@/components/legal'
import { NeonButton } from '@/components/neon-button'
import { Panel } from '@/components/panel'
import { PixelTitle } from '@/components/pixel-title'
import { Screen } from '@/components/screen'
import { StateView } from '@/components/state-view'
import Animated, { FadeInDown, FlipInXUp } from 'react-native-reanimated'
import { fetchLeaderboard, utcToday, type LeaderboardResult } from '@/src/api/proxy'
import { leaderboardMySummary, leaderboardScoreRatio, podiumBadge, podiumOrder } from '@/src/game/view'
import { getSettings, subscribeSettings } from '@/src/settings'
import { colors, fonts, scaledFont, sizes, space, themeColor } from '@/src/theme'

/** Classement du jour (top 50, meilleur score par wallet) : podium arcade top 3, barres proportionnelles, ligne « vous » mise en avant. */
export default function LeaderboardScreen() {
  const router = useRouter()
  const { account } = useMobileWallet()
  const me = account ? account.address.toBase58() : null
  const [date] = useState(utcToday)
  const [res, setRes] = useState<LeaderboardResult | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [settings, setSettings] = useState(() => getSettings())
  useEffect(() => subscribeSettings(setSettings), [])
  const { textSize, colorblind, quality } = settings
  const animate = quality === 'high'
  const smFont = { fontSize: scaledFont(sizes.font.sm, textSize) }
  const xsFont = { fontSize: scaledFont(sizes.font.xs, textSize) }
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

  const refresh = useCallback(() => {
    setRefreshing(true)
    void fetchLeaderboard(date).then((r) => {
      setRes(r)
      setRefreshing(false)
    })
  }, [date])

  const top = useMemo(() => (res && res.kind === 'ok' ? res.top : []), [res])
  const mySummary = useMemo(() => leaderboardMySummary(top, me), [top, me])
  const podium = useMemo(() => podiumOrder(top), [top])
  const topScore = top.length > 0 ? top[0].score : 0
  const panelTitle =
    res && res.kind === 'ok' && top.length > 0
      ? `TOP 50 · ${top.length} ${top.length > 1 ? 'JOUEURS' : 'JOUEUR'}`
      : 'TOP 50'
  const accentColor = themeColor('accent', colorblind)
  const magentaColor = themeColor('magenta', colorblind)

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
          {mySummary ? (
            <View
              style={[styles.myCard, { borderColor: magentaColor }]}
              accessible
              accessibilityLabel={`Votre rang : ${mySummary.rank}, ${mySummary.score} points, ${mySummary.text}`}
            >
              <Text style={[styles.mineRank, { color: magentaColor }]}>VOTRE RANG #{mySummary.rank}</Text>
              <Text style={[styles.myGap, smFont]}>{mySummary.text}</Text>
            </View>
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
        <Panel title={panelTitle} tone="gold" style={styles.list}>
          {res === null ? (
            <StateView kind="loading" message="Lecture du classement" />
          ) : res.kind === 'unavailable' ? (
            <StateView
              kind="offline"
              title="CLASSEMENT INDISPONIBLE"
              message="Serveur injoignable ou classement momentanément coupé (n/d). Tes scores restent jouables hors ligne."
              onRetry={retry}
            />
          ) : top.length === 0 ? (
            <StateView kind="empty" title="PERSONNE ENCORE" message="Aucun score aujourd’hui. Sois le premier !" />
          ) : (
            <FlatList
              data={top}
              keyExtractor={(r) => r.wallet}
              refreshing={refreshing}
              onRefresh={refresh}
              ListHeaderComponent={
                podium.length > 0 ? (
                  <View style={styles.podiumRow} accessible accessibilityLabel="Podium du jour">
                    {podium.map((item, idx) => {
                      const badge = podiumBadge(item.rank)
                      const toneColor = badge ? themeColor(badge.tone, colorblind) : accentColor
                      const mine = item.wallet === me
                      const isFirst = item.rank === 1
                      return (
                        <Animated.View
                          key={item.wallet}
                          entering={
                            animate
                              ? FadeInDown.delay(idx * sizes.leaderboard.podiumDelayMs).duration(
                                  sizes.leaderboard.podiumAnimMs,
                                )
                              : undefined
                          }
                          style={[
                            styles.podiumCard,
                            isFirst && styles.podiumFirst,
                            { borderColor: mine ? magentaColor : toneColor },
                            mine && styles.podiumMine,
                          ]}
                          accessible
                          accessibilityLabel={`Podium rang ${item.rank}, ${mine ? 'vous' : ellipsify(item.wallet)}, ${item.score} points`}
                        >
                          <Text style={[styles.podiumRank, { color: toneColor }]}>
                            {badge ? `${badge.symbol} #${item.rank}` : `#${item.rank}`}
                          </Text>
                          <Text style={[styles.podiumWallet, xsFont, mine && styles.mineText]} numberOfLines={1}>
                            {ellipsify(item.wallet)}
                            {mine ? ' (vous)' : ''}
                          </Text>
                          <Text style={[styles.podiumScore, { color: toneColor }]}>{item.score}</Text>
                        </Animated.View>
                      )
                    })}
                  </View>
                ) : undefined
              }
              renderItem={({ item, index }) => {
                const mine = item.wallet === me
                const badge = podiumBadge(item.rank)
                const medalColor = badge ? themeColor(badge.tone, colorblind) : null
                const barColor = mine ? magentaColor : (medalColor ?? accentColor)
                const ratio = leaderboardScoreRatio(item.score, topScore)
                return (
                  <Animated.View
                    entering={
                      animate
                        ? FlipInXUp.delay(
                            Math.min(index, sizes.ui3d.rowStaggerMax) * sizes.ui3d.rowStaggerMs,
                          ).duration(sizes.ui3d.flipMs)
                        : undefined
                    }
                    style={[styles.lineWrap, mine && [styles.mine, { borderColor: magentaColor }]]}
                    accessible
                    accessibilityLabel={`Rang ${item.rank}, ${mine ? 'vous' : ellipsify(item.wallet)}, ${item.score} points`}
                  >
                    <View style={styles.line}>
                      <Text style={[styles.rank, { color: medalColor ?? colors.textDim }]}>
                        {badge ? `${badge.symbol} #${item.rank}` : `#${item.rank}`}
                      </Text>
                      <Text style={[styles.wallet, mdFont, mine && styles.mineText]} numberOfLines={1}>
                        {ellipsify(item.wallet)}
                        {mine ? '  (vous)' : ''}
                      </Text>
                      <Text style={[styles.score, { color: medalColor ?? accentColor }]}>{item.score}</Text>
                    </View>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          { width: `${Math.round(ratio * 100)}%`, backgroundColor: barColor },
                        ]}
                      />
                    </View>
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
  myCard: {
    backgroundColor: colors.mineRow,
    borderWidth: 1,
    borderRadius: sizes.radius / 2,
    paddingVertical: space.xs,
    paddingHorizontal: space.sm,
    gap: 2,
  },
  mineRank: { color: colors.magenta, fontFamily: fonts.pixel, fontSize: sizes.pixel.sm },
  myGap: { color: colors.warn, fontWeight: '700' },
  podiumRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.sm,
    paddingTop: sizes.leaderboard.podiumLiftPx,
    paddingBottom: space.md,
    marginBottom: space.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.panelBorder,
  },
  podiumCard: {
    flex: 1,
    backgroundColor: colors.lane,
    borderWidth: 1.5,
    borderRadius: sizes.radius / 2,
    paddingVertical: space.xs,
    paddingHorizontal: space.xs,
    alignItems: 'center',
    gap: 2,
  },
  podiumFirst: {
    marginBottom: sizes.leaderboard.podiumLiftPx,
    backgroundColor: colors.selectedBg,
  },
  podiumMine: {
    backgroundColor: colors.mineRow,
  },
  podiumRank: { fontFamily: fonts.pixel, fontSize: sizes.pixel.xs },
  podiumWallet: { color: colors.text, fontWeight: '700' },
  podiumScore: { fontFamily: fonts.pixel, fontSize: sizes.pixel.sm },
  lineWrap: {
    paddingVertical: space.xs,
    paddingHorizontal: space.xs,
    gap: 4,
  },
  line: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'center',
  },
  rank: { fontFamily: fonts.pixel, fontSize: sizes.pixel.sm, width: 72 },
  wallet: { color: colors.text, fontSize: sizes.font.md, flex: 1 },
  score: { color: colors.accent, fontFamily: fonts.pixel, fontSize: sizes.pixel.sm },
  barTrack: {
    height: sizes.leaderboard.barHeight,
    backgroundColor: colors.hpBack,
    borderRadius: sizes.leaderboard.barHeight,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: sizes.leaderboard.barHeight,
  },
  mine: {
    backgroundColor: colors.mineRow,
    borderWidth: 1,
    borderColor: colors.magenta,
    borderRadius: sizes.radius / 2,
  },
  mineText: { color: colors.warn, fontWeight: '800' },
})
