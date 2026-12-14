import { type ReactNode } from 'react'
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Backdrop } from '@/components/backdrop'
import { colors, space } from '@/src/theme'

/** Écran standard hors jeu : fond arcade + zone sûre + défilement (paysage, petits écrans). */
export function Screen({
  children,
  scroll = true,
  contentStyle,
}: {
  children: ReactNode
  scroll?: boolean
  contentStyle?: StyleProp<ViewStyle>
}) {
  return (
    <SafeAreaView style={styles.screen}>
      <Backdrop />
      {scroll ? (
        <ScrollView contentContainerStyle={[styles.content, contentStyle]}>{children}</ScrollView>
      ) : (
        <View style={[styles.content, styles.fill, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.xl, gap: space.xl },
  fill: { flex: 1 },
})
