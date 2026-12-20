import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { NeonButton } from '@/components/neon-button'
import { Panel } from '@/components/panel'
import { PixelTitle } from '@/components/pixel-title'
import { Screen } from '@/components/screen'
import { HELP_CARDS, markHelpSeen } from '@/src/help'
import { getSettings, subscribeSettings } from '@/src/settings'
import { colors, scaledFont, sizes, space } from '@/src/theme'

const CARD_ROWS = [HELP_CARDS.slice(0, 2), HELP_CARDS.slice(2, 4)] as const

/** « Comment jouer » : 4 cartes courtes en grille 2×2. Ouverte une fois au 1er lancement, puis depuis l'accueil ou les Réglages. */
export default function HelpScreen() {
  const router = useRouter()
  const [textSize, setTextSize] = useState(() => getSettings().textSize)
  useEffect(() => subscribeSettings((s) => setTextSize(s.textSize)), [])
  useEffect(() => {
    void markHelpSeen()
  }, [])
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'))
  const fontSize = scaledFont(sizes.font.md, textSize)
  const lineHeight = Math.round(fontSize * 1.35)
  return (
    <Screen>
      <PixelTitle size="lg">COMMENT JOUER</PixelTitle>
      <View style={styles.grid}>
        {CARD_ROWS.map((row, i) => (
          <View key={i} style={styles.row}>
            {row.map((c) => (
              <Panel key={c.title} title={c.title} tone={c.tone} style={styles.card}>
                <Text style={[styles.txt, { fontSize, lineHeight }]}>{c.body}</Text>
              </Panel>
            ))}
          </View>
        ))}
      </View>
      <NeonButton title="C’EST PARTI" accessibilityLabel="Fermer l’aide" onPress={back} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  grid: { gap: space.md },
  row: { flexDirection: 'row', gap: space.md },
  card: { flex: 1 },
  txt: { color: colors.text, fontSize: sizes.font.md },
})
