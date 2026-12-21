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
import {
  leaderboardMySummary,
  leaderboardScoreRatio,
  leaderboardStats,
  podiumBadge,
  podiumOrder,
} from '@/src/game/view'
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
  const stats = useMemo(() => leaderboardStats(top), [top])
  const topScore = stats ? stats.topScore : 0
  const panelTitle =
    res && res.kind === 'ok' && top.length > 0
      ? `TOP 50 · ${top.length} ${top.length > 1 ? 'JOUEURS' : 'JOUEUR'}`
      : 'TOP 50'
  const accentColor = themeColor('accent', colorblind)
  const magentaColor = themeColor('magenta', colorblind)
  const goldColor = themeColor('gold', colorblind)
  const warnColor = themeColor('warn', colorblind)
  const myRatio = mySummary ? leaderboardScoreRatio(mySummary.score, topScore) : 0
  const myBorderColor = mySummary?.rank === 1 ? goldColor : magentaColor

  return (
    <Screen scroll={false}>
      <View style={styles.row}>
        <View style={styles.side}>
          <PixelTitle size="lg">CLASSEMENT</PixelTitle>
          <View style={styles.metaPills}>
            <View style={[styles.metaPill, { borderColor: goldColor }]}>
              <Text style={[styles.metaPillText, xsFont, { color: goldColor }]}>UTC · {date}</Text>
            </View>
            {Platform.OS !== 'web' ? (
              <View style={[styles.metaPill, { borderColor: me ? accentColor : colors.panelBorder }]}>
                <Text
                  style={[styles.metaPillText, xsFont, { color: me ? accentColor : colors.textDim }]}
                  numberOfLines={1}
                >
                  {me ? `● ${ellipsify(me)}` : '○ Hors wallet'}
                </Text>
              </View>
            ) : (
              <Text style={[styles.dim, smFont]}>Démo web : classement en lecture seule.</Text>
            )}
          </View>
          {mySummary ? (
            <View
              style={[styles.myCard, { borderColor: myBorderColor, borderLeftColor: myBorderColor }]}
              accessible
              accessibilityLabel={`Votre rang : ${mySummary.rank}, ${mySummary.score} points, ${mySummary.text}`}
            >
              <View style={styles.myTopRow}>
                <Text style={[styles.mineRank, { color: myBorderColor }]}>RANG #{mySummary.rank}</Text>
                <Text style={[styles.myScore, { color: goldColor }]}>
                  {mySummary.score} <Text style={styles.unit}>PTS</Text>
                </Text>
              </View>
              <Text style={[styles.myGap, smFont, { color: warnColor }]}>{mySummary.text}</Text>
              <View style={styles.myBarTrack}>
                <View
                  style={[
                    styles.barFill,
                    { width: `${Math.max(4, Math.round(myRatio * 100))}%`, backgroundColor: myBorderColor },
                  ]}
                />
              </View>
            </View>
          ) : me && res?.kind === 'ok' && stats ? (
            <View
              style={[styles.unrankedCard, { borderLeftColor: accentColor }]}
              accessible
              accessibilityLabel="Pas encore classé aujourd'hui"
            >
              <Text style={[styles.unrankedTitle, { color: accentColor }]}>PAS ENCORE CLASSÉ</Text>
              <Text style={[styles.dim, xsFont]}>
                {stats.count >= 50
                  ? `Seuil Top 50 : ${stats.entryScore} pts`
                  : 'Joue le niveau du jour pour entrer au Top 50'}
              </Text>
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
                  <View style={styles.headerBlock}>
                    <View style={styles.podiumRow} accessible accessibilityLabel="Podium du jour">
                      {podium.map((item, idx) => {
                        const badge = podiumBadge(item.rank)
                        const toneColor = badge ? themeColor(badge.tone, colorblind) : accentColor
                        const mine = item.wallet === me
                        const isFirst = item.rank === 1
                        const isSecond = item.rank === 2
                        const cardColor = mine ? magentaColor : toneColor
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
                              isSecond && styles.podiumSecond,
                              { borderColor: cardColor, borderTopColor: cardColor },
                              mine && styles.podiumMine,
                            ]}
                            accessible
                            accessibilityLabel={`Podium rang ${item.rank}, ${mine ? 'vous' : ellipsify(item.wallet)}, ${item.score} points`}
                          >
                            <View style={styles.podiumTopRow}>
                              <Text style={[styles.podiumRank, { color: toneColor }]}>
                                {badge ? `${badge.symbol} #${item.rank}` : `#${item.rank}`}
                              </Text>
                              {mine ? (
                                <View style={[styles.youPill, { borderColor: magentaColor }]}>
                                  <Text style={[styles.youPillText, { color: magentaColor }]}>VOUS</Text>
                                </View>
                              ) : null}
                            </View>
                            <Text
                              style={[styles.podiumWallet, xsFont, mine && [styles.mineText, { color: warnColor }]]}
                              numberOfLines={1}
                            >
                              {ellipsify(item.wallet)}
                            </Text>
                            <Text style={[styles.podiumScore, { color: toneColor }]}>
                              {item.score}
                              <Text style={styles.unit}> PTS</Text>
                            </Text>
                          </Animated.View>
                        )
                      })}
                    </View>
                    {stats ? (
                      <View
                        style={styles.statsStrip}
                        accessible
                        accessibilityLabel={`Record du jour ${stats.topScore} points, moyenne ${stats.avgScore} points`}
                      >
                        <Text style={[styles.statText, xsFont, { color: goldColor }]}>
                          ★ RECORD · {stats.topScore} PTS
                        </Text>
                        <Text style={[styles.statSep, xsFont]}>·</Text>
                        <Text style={[styles.statText, xsFont]}>MOY · {stats.avgScore} PTS</Text>
                        {stats.count >= 50 ? (
                          <>
                            <Text style={[styles.statSep, xsFont]}>·</Text>
                            <Text style={[styles.statText, xsFont]}>SEUIL · {stats.entryScore}</Text>
                          </>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                ) : undefined
              }
              renderItem={({ item, index }) => {
                const mine = item.wallet === me
                const badge = podiumBadge(item.rank)
                const medalColor = badge ? themeColor(badge.tone, colorblind) : null
                const barColor = mine ? magentaColor : (medalColor ?? accentColor)
                const leftStripe = mine ? magentaColor : (medalColor ?? 'transparent')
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
                    style={[
                      styles.lineWrap,
                      index % 2 === 1 && !mine && styles.lineAlt,
                      { borderLeftColor: leftStripe },
                      mine && [styles.mine, { borderColor: magentaColor }],
                    ]}
                    accessible
                    accessibilityLabel={`Rang ${item.rank}, ${mine ? 'vous' : ellipsify(item.wallet)}, ${item.score} points`}
                  >
                    <View style={styles.line}>
                      <Text style={[styles.rank, { color: medalColor ?? colors.textDim }]}>
                        {badge ? `${badge.symbol} #${item.rank}` : `#${item.rank}`}
                      </Text>
                      <View style={styles.walletWrap}>
                        <Text
                          style={[styles.wallet, mdFont, mine && [styles.mineText, { color: warnColor }]]}
                          numberOfLines={1}
                        >
                          {ellipsify(item.wallet)}
                        </Text>
                        {mine ? (
                          <View style={[styles.youPill, { borderColor: magentaColor }]}>
                            <Text style={[styles.youPillText, { color: magentaColor }]}>VOUS</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={[styles.score, { color: medalColor ?? accentColor }]}>
                        {item.score}
                        <Text style={styles.unit}> PTS</Text>
                      </Text>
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
  side: { width: 240, gap: space.sm },
  footer: { marginTop: 'auto', gap: space.xs },
  list: { flex: 1 },
  dim: { color: colors.textDim, fontSize: sizes.font.sm },
  metaPills: { gap: space.xs },
  metaPill: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: colors.lane,
    borderWidth: 1,
    borderRadius: sizes.radius / 2,
    paddingVertical: 3,
    paddingHorizontal: space.sm,
  },
  metaPillText: { fontWeight: '700', letterSpacing: 0.4 },
  myCard: {
    backgroundColor: colors.mineRow,
    borderWidth: 1,
    borderLeftWidth: 3,
    borderRadius: sizes.radius / 2,
    paddingVertical: space.xs,
    paddingHorizontal: space.sm,
    gap: 4,
  },
  myTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.xs },
  mineRank: { color: colors.magenta, fontFamily: fonts.pixel, fontSize: sizes.pixel.xs },
  myScore: { fontFamily: fonts.pixel, fontSize: sizes.pixel.xs },
  myGap: { color: colors.warn, fontWeight: '700' },
  myBarTrack: {
    height: 3,
    backgroundColor: colors.hpBack,
    borderRadius: 3,
    overflow: 'hidden',
  },
  unrankedCard: {
    backgroundColor: colors.lane,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderLeftWidth: 3,
    borderRadius: sizes.radius / 2,
    paddingVertical: space.xs,
    paddingHorizontal: space.sm,
    gap: 2,
  },
  unrankedTitle: { fontFamily: fonts.pixel, fontSize: sizes.pixel.xs },
  headerBlock: {
    borderBottomWidth: 1,
    borderBottomColor: colors.panelBorder,
    paddingBottom: space.sm,
    marginBottom: space.xs,
    gap: space.xs,
  },
  podiumRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.sm,
    paddingTop: sizes.leaderboard.podiumLiftPx,
  },
  podiumCard: {
    flex: 1,
    backgroundColor: colors.lane,
    borderWidth: 1.5,
    borderTopWidth: 3,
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
  podiumSecond: {
    marginBottom: Math.round(sizes.leaderboard.podiumLiftPx / 2),
  },
  podiumMine: {
    backgroundColor: colors.mineRow,
  },
  podiumTopRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  podiumRank: { fontFamily: fonts.pixel, fontSize: sizes.pixel.xs },
  podiumWallet: { color: colors.text, fontWeight: '700' },
  podiumScore: { fontFamily: fonts.pixel, fontSize: sizes.pixel.sm },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: space.xs,
    backgroundColor: colors.lane,
    borderRadius: sizes.radius / 2,
    paddingVertical: 4,
    paddingHorizontal: space.sm,
  },
  statText: { color: colors.textDim, fontWeight: '700', letterSpacing: 0.4 },
  statSep: { color: colors.panelBorder, fontWeight: '700' },
  lineWrap: {
    paddingVertical: space.xs,
    paddingHorizontal: space.xs,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
    borderRadius: sizes.radius / 2,
    gap: 4,
  },
  lineAlt: {
    backgroundColor: colors.laneAlt,
  },
  line: {
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'center',
  },
  rank: { fontFamily: fonts.pixel, fontSize: sizes.pixel.sm, width: 72 },
  walletWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.xs, minWidth: 0 },
  wallet: { color: colors.text, fontSize: sizes.font.md, flexShrink: 1 },
  youPill: {
    borderWidth: 1,
    borderRadius: 4,
    paddingVertical: 1,
    paddingHorizontal: 5,
    backgroundColor: colors.selectedBg,
  },
  youPillText: { fontFamily: fonts.pixel, fontSize: 8 },
  score: { color: colors.accent, fontFamily: fonts.pixel, fontSize: sizes.pixel.sm },
  unit: { fontFamily: fonts.pixel, fontSize: sizes.pixel.xs, color: colors.textDim },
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
    borderLeftWidth: 3,
    borderColor: colors.magenta,
    borderRadius: sizes.radius / 2,
  },
  mineText: { color: colors.warn, fontWeight: '800' },
})
