import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { NeonButton } from '@/components/neon-button'
import { PROXY_URL, utcToday } from '@/src/api/proxy'
import { buildScoreMessage } from '@/src/api/scoreMessage'
import { encodeBase58, extractSignature, postScore, submitResultText, uuidV4 } from '@/src/api/submitScore'
import { colors, sizes } from '@/src/theme'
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
  const today = utcToday()

  if (mode !== 'daily') return <Text style={styles.dim}>Entraînement : score non classé.</Text>
  if (date !== today) {
    return (
      <Text style={styles.dim}>
        Ce niveau date du {date ?? 'n/d'} : seul le niveau du jour ({today}) est classé.
      </Text>
    )
  }

  async function submit() {
    setResult(null)
    try {
      let acc = account
      if (!acc) {
        setPhase('connecting')
        try {
          acc = await connect()
        } catch {
          setPhase('idle')
          setResult({ text: 'Connexion au wallet annulée.', tone: 'warn' })
          return
        }
      }
      const wallet = acc.address.toBase58()
      let message: string
      try {
        message = buildScoreMessage({ date: today, score: Math.floor(score), wallet, nonce: uuidV4() })
      } catch {
        setPhase('idle')
        setResult({ text: 'Score ou wallet invalide : envoi impossible.', tone: 'error' })
        return
      }
      const bytes = new TextEncoder().encode(message)
      setPhase('signing')
      let signed: Uint8Array
      try {
        signed = await signMessages(bytes)
      } catch {
        setPhase('idle')
        setResult({ text: 'Signature annulée ou refusée par le wallet.', tone: 'warn' })
        return
      }
      const sig = extractSignature(signed, bytes, acc.address.toBytes())
      if (!sig) {
        setPhase('idle')
        setResult({ text: 'Signature illisible : wallet non compatible.', tone: 'error' })
        return
      }
      setPhase('sending')
      const r = await postScore(PROXY_URL, { message, signature: encodeBase58(sig), publicKey: wallet }, (url, init) =>
        fetch(url, init),
      )
      setResult(submitResultText(r))
      setPhase('done')
    } catch {
      setPhase('idle')
      setResult({ text: 'Erreur inattendue pendant l’envoi.', tone: 'error' })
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
  const toneColor = result?.tone === 'ok' ? colors.up : result?.tone === 'warn' ? colors.warn : colors.danger

  return (
    <View style={styles.box}>
      <NeonButton title={label} disabled={busy} onPress={() => void submit()} />
      {busy ? <ActivityIndicator color={colors.accent} /> : null}
      <Text style={styles.dim}>
        {account ? 'Wallet : ' + ellipsify(account.address.toBase58()) + ' · ' : ''}Signature d’un message, aucune
        transaction.
      </Text>
      {result ? <Text style={[styles.result, { color: toneColor }]}>{result.text}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: sizes.gap / 2 },
  dim: { color: colors.textDim, fontSize: sizes.font.sm },
  result: { fontSize: sizes.font.sm, fontWeight: '700' },
})
