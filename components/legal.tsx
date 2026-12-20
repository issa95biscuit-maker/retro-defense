import { useEffect, useState } from 'react'
import { Linking, Pressable, StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native'
import { getSettings, subscribeSettings } from '@/src/settings'
import { colors, scaledFont, sizes } from '@/src/theme'

export const DISCLAIMER = 'Jeu basé sur des données de marché. Pas un conseil d’achat ou de vente.'
export const COINGECKO_URL = 'https://www.coingecko.com'

function useTextSize() {
  const [textSize, setTextSize] = useState(() => getSettings().textSize)
  useEffect(() => subscribeSettings((s) => setTextSize(s.textSize)), [])
  return textSize
}

/** « Data by CoinGecko » : visible sur tous les écrans, ouvre coingecko.com. */
export function CoinGeckoAttribution({ style }: { style?: StyleProp<TextStyle> }) {
  const textSize = useTextSize()
  return (
    <Pressable accessibilityRole="link" hitSlop={8} onPress={() => void Linking.openURL(COINGECKO_URL)}>
      <Text style={[styles.attr, { fontSize: scaledFont(sizes.font.xs, textSize) }, style]}>Data by CoinGecko</Text>
    </Pressable>
  )
}

export function Disclaimer({ style }: { style?: StyleProp<TextStyle> }) {
  const textSize = useTextSize()
  return (
    <Text style={[styles.disclaimer, { fontSize: scaledFont(sizes.font.xs, textSize) }, style]}>{DISCLAIMER}</Text>
  )
}

const styles = StyleSheet.create({
  attr: { color: colors.accent, fontSize: sizes.font.xs, textDecorationLine: 'underline' },
  disclaimer: { color: colors.textDim, fontSize: sizes.font.xs, fontStyle: 'italic' },
})
