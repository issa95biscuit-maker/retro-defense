import { Linking, Pressable, StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native'
import { colors, sizes } from '@/src/theme'

export const DISCLAIMER = 'Jeu basé sur des données de marché. Pas un conseil d’achat ou de vente.'
export const COINGECKO_URL = 'https://www.coingecko.com'

/** « Data by CoinGecko » : visible sur tous les écrans, ouvre coingecko.com. */
export function CoinGeckoAttribution({ style }: { style?: StyleProp<TextStyle> }) {
  return (
    <Pressable accessibilityRole="link" hitSlop={8} onPress={() => void Linking.openURL(COINGECKO_URL)}>
      <Text style={[styles.attr, style]}>Data by CoinGecko</Text>
    </Pressable>
  )
}

export function Disclaimer({ style }: { style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.disclaimer, style]}>{DISCLAIMER}</Text>
}

const styles = StyleSheet.create({
  attr: { color: colors.accent, fontSize: sizes.font.xs, textDecorationLine: 'underline' },
  disclaimer: { color: colors.textDim, fontSize: sizes.font.xs, fontStyle: 'italic' },
})
