import { useEffect } from 'react';

import { DarkTheme, Stack, ThemeProvider, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ActivityIndicator, View } from 'react-native';

import { Cinema } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/lib/auth';
import { StoreProvider } from '@/lib/store';

SplashScreen.preventAutoHideAsync();

/** Redirects signed-out users to /auth and signed-in users away from it. */
function AuthGate() {
  const { user, hydrated } = useAuth();
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    if (!hydrated) return;
    const inAuth = segments[0] === 'auth';
    if (!user && !inAuth) router.replace('/auth' as never);
    else if (user && inAuth) router.replace('/(tabs)' as never);
  }, [user, hydrated, segments, router]);

  return null;
}

function Gate() {
  const { hydrated } = useAuth();

  if (!hydrated) {
    // Dark background matches the splash color so there's no white flash.
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: Cinema.background,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <ActivityIndicator size="large" color={Cinema.blue} />
      </View>
    );
  }

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: Cinema.background },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="show/[id]"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="library/shows"
          options={{ headerShown: false, animation: 'slide_from_right' }}
        />
        <Stack.Screen
          name="library/episodes"
          options={{ headerShown: false, animation: 'slide_from_right' }}
        />
        <Stack.Screen
          name="friend/[id]"
          options={{ headerShown: false, animation: 'slide_from_right' }}
        />
        <Stack.Screen name="auth" options={{ headerShown: false }} />
      </Stack>
      <AuthGate />
    </>
  );
}

export default function RootLayout() {
  useEffect(() => {
    // Hide the splash screen once the app has mounted
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider
          value={{
            ...DarkTheme,
            colors: {
              ...DarkTheme.colors,
              background: Cinema.background,
              card: Cinema.card,
              text: Cinema.text,
              border: Cinema.border,
              primary: Cinema.blue,
            },
          }}>
          <AuthProvider>
            <StoreProvider>
              <StatusBar style="light" />
              <Gate />
            </StoreProvider>
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
