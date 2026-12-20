import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { colors, fonts, sizes } from '@/src/theme'

/** Web téléphone : le plateau 5×9 se joue en paysage. */
export function RotateHint() {
  const [portrait, setPortrait] = useState(false)
  useEffect(() => {
    const update = () => setPortrait(window.innerHeight > window.innerWidth + 40)
    update()
    window.addEventListener('resize', update)
    window.addEventListener('orientationchange', update)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('orientationchange', update)
    }
  }, [])
  if (!portrait) return null
  return (
    <View pointerEvents="none" style={styles.wrap}>
      <Text style={styles.txt}>Tournez le téléphone en paysage pour mieux voir la grille.</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 8,
    alignItems: 'center',
    zIndex: 20,
  },
  txt: {
    color: colors.text,
    fontFamily: fonts.pixel,
    fontSize: sizes.pixel.xs,
    backgroundColor: colors.overlay,
    paddingHorizontal: 10,
    paddingVertical: 6,
    textAlign: 'center',
  },
})
