import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { colors, sizes } from '@/src/theme'
import { fetchDailyLevel, fmtPct, PROXY_URL } from '@/src/api/proxy'
import { setDailyLevel } from '@/src/api/session'
import { levelLabels } from '@/src/game/view'
import { CoinGeckoAttribution, Disclaimer } from '@/components/legal'
import type { LevelResult } from '@/src/game/level-types'
import { AppConfig } from '@/constants/app-config'
import { formatError } from '@/utils/format-error'

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`

function Btn({ title, onPress, disabled }: { title: string; onPress?: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.btn, disabled && { backgroundColor: colors.buttonDisabled }]}
    >
      <Text style={[styles.btnText, disabled && { color: colors.textDim }]}>{title}</Text>
    </Pressable>
  )
}

export default function HomeScreen() {
  const { account, connect, disconnect, signIn } = useMobileWallet()
  const [level, setLevel] = useState<LevelResult | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const router = useRouter()

  useEffect(() => {
    let alive = true
    void fetchDailyLevel().then((r) => {
      if (!alive) return
      setDailyLevel(r.kind === 'ok' ? r.level : null)
      setLevel(r)
    })
    return () => {
      alive = false
    }
  }, [])
  const reload = useCallback(() => {
    setLevel(null)
    void fetchDailyLevel().then((r) => {
      setDailyLevel(r.kind === 'ok' ? r.level : null)
      setLevel(r)
    })
  }, [])

  async function onConnect() {
    setMsg(null)
    try {
      if (account) {
        await disconnect()
        return
      }
      try {
        // Sign-In With Solana : autorisation MWA + signature en une seule demande (aucune transaction)
        await signIn({ domain: 'retro-defense.app', uri: AppConfig.uri, statement: 'Connexion à RETRO Defense' })
      } catch {
        await connect() // wallet sans SIWS : simple autorisation
      }
      setMsg('Wallet connecté')
    } catch (e) {
      setMsg(formatError(e))
    }
  }

  const ok = level?.kind === 'ok' ? level.level : null
  const labels = levelLabels(ok)

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.row}>
        <View style={styles.col}>
          <Text style={styles.logo}>RETRO Defense</Text>
          <Text style={styles.dim}>Robots contre aliens — niveau du jour généré par le marché</Text>
          <Btn
            title={account ? `Déconnecter ${short(account.address.toString())}` : 'Connecter le wallet'}
            onPress={() => void onConnect()}
          />
          {msg ? <Text style={styles.dim}>{msg}</Text> : null}
          <Btn
            title="Jouer au niveau du jour"
            disabled={!ok}
            onPress={() => router.push({ pathname: '/game', params: { mode: 'daily', run: String(Date.now()) } })}
          />
          <Btn
            title="Entraînement"
            onPress={() => router.push({ pathname: '/game', params: { mode: 'training', run: String(Date.now()) } })}
          />
          <Btn title="Classement" onPress={() => router.push('/leaderboard')} />
          <Btn title="Réglages" onPress={() => router.push('/settings')} />
          <Disclaimer />
        </View>

        <View style={[styles.col, styles.panel]}>
          <Text style={styles.h2}>Niveau du jour</Text>
          {level === null ? (
            <Text style={styles.dim}>Chargement…</Text>
          ) : ok ? (
            <>
              <Text style={styles.txt}>Date (UTC) : {ok.date}</Text>
              <Text style={styles.txt}>
                Vagues : {(ok.waves ?? []).length} · Boss :{' '}
                {ok.boss ? `Rug Mothership (${ok.boss.token?.symbol ?? 'n/d'})` : 'non'}
              </Text>
              <Text style={styles.txt}>Données : {ok.dataTimestamp ?? 'n/d'}</Text>
              {(ok.waves ?? []).map((w, i) => {
                const l = labels.waves[i]
                return (
                  <Text key={i} style={styles.small}>
                    Vague {i + 1} :{' '}
                    <Text style={{ color: l?.down ? colors.down : l?.down === false ? colors.up : colors.textDim }}>
                      {l ? l.symbol + ' ' + l.pct : 'n/d'}
                    </Text>{' '}
                    → {w?.count ?? 'n/d'} × {w?.alienType ?? 'n/d'}
                  </Text>
                )
              })}
              {(ok.robotBuffs ?? []).map((b) => (
                <Text key={b.robot} style={styles.small}>
                  Bonus {b.robot} :{' '}
                  <Text style={{ color: colors.up }}>
                    {(b.token?.symbol ?? 'n/d').toUpperCase()} {fmtPct(b.token?.change24h)}
                  </Text>
                </Text>
              ))}
              {ok.stale ? <Text style={{ color: colors.warn }}>Données d’hier (CoinGecko indisponible)</Text> : null}
            </>
          ) : (
            <>
              <Text style={{ color: colors.warn }}>Données de marché indisponibles.</Text>
              <Text style={styles.dim}>Entraînement disponible (sans données de marché).</Text>
              {!PROXY_URL ? <Text style={styles.dim}>EXPO_PUBLIC_PROXY_URL non défini.</Text> : null}
              <Btn title="Réessayer" onPress={reload} />
            </>
          )}
          <CoinGeckoAttribution style={styles.attr} />
        </View>
      </ScrollView>
    </SafeAreaView>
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
  logo: { color: colors.accent, fontSize: sizes.font.xl, fontWeight: '800', letterSpacing: 2 },
  h2: { color: colors.text, fontSize: sizes.font.lg, fontWeight: '700' },
  txt: { color: colors.text, fontSize: sizes.font.md },
  dim: { color: colors.textDim, fontSize: sizes.font.sm },
  small: { color: colors.text, fontSize: sizes.font.sm },
  attr: { color: colors.accent, fontSize: sizes.font.sm, textDecorationLine: 'underline', marginTop: sizes.gap },
  btn: {
    height: sizes.buttonHeight,
    borderRadius: sizes.radius,
    backgroundColor: colors.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: colors.buttonText, fontSize: sizes.font.md, fontWeight: '700' },
})
