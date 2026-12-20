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

/** « Comment jouer » : 3 cartes courtes. Ouverte une fois au 1er lancement, puis depuis l'accueil ou les Réglages. */
export default function HelpScreen() {
  const router = useRouter()
  const [textSize, setTextSize] = useState(() => getSettings().textSize)
  useEffect(() => subscribeSettings((s) => setTextSize(s.textSize)), [])
  useEffect(() => {
    void markHelpSeen()
  }, [])
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'))
  return (
    <Screen>
      <PixelTitle size="lg">COMMENT JOUER</PixelTitle>
      <View style={styles.row}>
        {HELP_CARDS.map((c) => (
          <Panel key={c.title} title={c.title} tone={c.tone} style={styles.card}>
            <Text style={[styles.txt, { fontSize: scaledFont(sizes.font.md, textSize) }]}>{c.body}</Text>
          </Panel>
        ))}
      </View>
      <NeonButton title="C’EST PARTI" accessibilityLabel="Fermer l’aide" onPress={back} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md },
  card: { flex: 1 },
  txt: { color: colors.text, fontSize: sizes.font.md },
})
