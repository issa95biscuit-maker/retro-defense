import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import { useEffect } from 'react'
import { initSound } from '@/src/audio/sound'
import { loadSettings } from '@/src/settings'
import { StatusBar } from 'expo-status-bar'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { RotateHint } from '@/components/rotate-hint'
import { SkiaGate } from '@/components/skia-gate'
import { colors, fonts } from '@/src/theme'

export default function RootLayout() {
  // Police pixel embarquée (Press Start 2P, licence OFL) : aucun téléchargement, fonctionne hors ligne.
  const [fontsLoaded, fontError] = useFonts({
    [fonts.pixel]: require('../assets/fonts/PressStart2P-Regular.ttf'),
  })
  useEffect(() => {
    void loadSettings()
    initSound()
  }, [])
  // Si la police échoue à se charger, le jeu démarre quand même avec la police système.
  if (!fontsLoaded && !fontError) return null
  return (
    <SkiaGate>
      <AppProviders>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'fade' }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="game" options={{ gestureEnabled: false }} />
          <Stack.Screen name="results" />
          <Stack.Screen name="leaderboard" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="help" />
        </Stack>
        <StatusBar style="light" hidden />
        <RotateHint />
      </AppProviders>
    </SkiaGate>
  )
}
