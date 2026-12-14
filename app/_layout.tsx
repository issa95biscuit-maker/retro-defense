import { Stack } from 'expo-router'
import { useEffect } from 'react'
import { loadSettings } from '@/src/settings'
import { StatusBar } from 'expo-status-bar'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { colors } from '@/src/theme'

export default function RootLayout() {
  useEffect(() => {
    void loadSettings()
  }, [])
  return (
    <AppProviders>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'fade' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="game" options={{ gestureEnabled: false }} />
        <Stack.Screen name="results" />
        <Stack.Screen name="leaderboard" />
        <Stack.Screen name="settings" />
      </Stack>
      <StatusBar style="light" hidden />
    </AppProviders>
  )
}
