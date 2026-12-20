import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native'
import { NeonButton } from '@/components/neon-button'
import { PROXY_URL, utcToday } from '@/src/api/proxy'
import { buildScoreMessage } from '@/src/api/scoreMessage'
import { encodeBase58, extractSignature, postScore, submitResultText, uuidV4 } from '@/src/api/submitScore'
import { getSettings, subscribeSettings } from '@/src/settings'
import { colors, scaledFont, sizes, space, themeColor } from '@/src/theme'
import { ellipsify } from '@/src/wallet-format'

type Phase = 'idle' | 'connecting' | 'signing' | 'sending' | 'done'

/**
 * « Signer et envoyer mon score » : message exact (scoreMessage.ts) signé via MWA signMessages
 * (aucune transaction), puis POST /api/score. Toutes les issues sont affichées en français ; rien ne lève.
 */
export function ScoreSubmit({ score, date, mode }: { score: number; date: string | null; mode: 'daily' | 'training' }) {
  const { account, connect, signMessages } = useMobileWallet()
  const [phase, setPhase] = useState<Phase>('idle')
  const [result, setResult] = useState<{ text: string; tone: 'ok' | 'warn' | 'error' } | null>(null)
  const [settings, setSettings] = useState(() => getSettings())
  const today = utcToday()
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    const unsub = subscribeSettings(setSettings)
    return () => {
      alive.current = false
      unsub()
    }
  }, [])
  const safeSet = {
    phase: (p: Phase) => alive.current && setPhase(p),
    result: (r: { text: string; tone: 'ok' | 'warn' | 'error' } | null) => alive.current && setResult(r),
  }

  const smFont = { fontSize: scaledFont(sizes.font.sm, settings.textSize) }

  if (Platform.OS === 'web') {
    return <Text style={[styles.dim, smFont]}>Démo web : score local uniquement, sans envoi au classement.</Text>
  }
  if (mode !== 'daily') return <Text style={[styles.dim, smFont]}>Entraînement : score non classé.</Text>
  if (date !== today) {
    return (
      <Text style={[styles.dim, smFont]}>
        Ce niveau date du {date ?? 'n/d'} : seul le niveau du jour ({today}) est classé.
      </Text>
    )
  }

  async function submit() {
    safeSet.result(null)
    try {
      let acc = account
      if (!acc) {
        safeSet.phase('connecting')
        try {
          acc = await connect()
        } catch {
          safeSet.phase('idle')
          safeSet.result({ text: 'Connexion au wallet annulée.', tone: 'warn' })
          return
        }
      }
      const wallet = acc.address.toBase58()
      let message: string
      try {
        message = buildScoreMessage({ date: today, score: Math.floor(score), wallet, nonce: uuidV4() })
      } catch {
        safeSet.phase('idle')
        safeSet.result({ text: 'Score ou wallet invalide : envoi impossible.', tone: 'error' })
        return
      }
      const bytes = new TextEncoder().encode(message)
      safeSet.phase('signing')
      let signed: Uint8Array
      try {
        signed = await signMessages(bytes)
      } catch {
        safeSet.phase('idle')
        safeSet.result({ text: 'Signature annulée ou refusée par le wallet.', tone: 'warn' })
        return
      }
      const sig = extractSignature(signed, bytes, acc.address.toBytes())
      if (!sig) {
        safeSet.phase('idle')
        safeSet.result({ text: 'Signature illisible : wallet non compatible.', tone: 'error' })
        return
      }
      safeSet.phase('sending')
      const r = await postScore(PROXY_URL, { message, signature: encodeBase58(sig), publicKey: wallet }, (url, init) =>
        fetch(url, init),
      )
      safeSet.result(submitResultText(r))
      safeSet.phase('done')
    } catch {
      safeSet.phase('idle')
      safeSet.result({ text: 'Erreur inattendue pendant l’envoi.', tone: 'error' })
    }
  }

  const busy = phase === 'connecting' || phase === 'signing' || phase === 'sending'
  const label =
    phase === 'connecting'
      ? 'Connexion au wallet…'
      : phase === 'signing'
        ? 'Signature dans le wallet…'
        : phase === 'sending'
          ? 'Envoi au classement…'
          : account
            ? 'Signer et envoyer mon score'
            : 'Connecter le wallet pour envoyer'
  const cb = settings.colorblind
  const toneColor =
    result?.tone === 'ok'
      ? themeColor('up', cb)
      : result?.tone === 'warn'
        ? themeColor('warn', cb)
        : themeColor('danger', cb)
  const tonePrefix = result?.tone === 'ok' ? '✔ ' : result?.tone === 'warn' ? '⚠ ' : '✖ '

  return (
    <View style={styles.box}>
      <NeonButton
        title={label.toUpperCase()}
        accessibilityLabel={label}
        small
        disabled={busy}
        variant="warn"
        onPress={() => void submit()}
      />
      {busy ? <ActivityIndicator color={colors.accent} /> : null}
      <Text style={[styles.dim, smFont]}>
        {account ? 'Wallet : ' + ellipsify(account.address.toBase58()) + ' · ' : ''}Signature d’un message, aucune
        transaction.
      </Text>
      {result ? (
        <Text accessibilityLiveRegion="polite" style={[styles.result, smFont, { color: toneColor }]}>
          {tonePrefix}
          {result.text}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: space.sm },
  dim: { color: colors.textDim, fontSize: sizes.font.sm },
  result: { fontSize: sizes.font.sm, fontWeight: '700' },
})
