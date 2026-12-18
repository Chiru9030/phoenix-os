import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { setupNotifications } from '../lib/notifications';
import { AppSessionProvider, useAppSession } from '../lib/session-context';
import { HUD } from '../lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function AuthNavigationGate() {
  const { session, authReady, needsOnboarding, bootstrap, bootstrapLoading } = useAppSession();
  const segments = useSegments() as string[];

  useEffect(() => {
    void setupNotifications();
  }, []);

  useEffect(() => {
    if (authReady) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [authReady]);

  useEffect(() => {
    if (!authReady) return;

    const topSegment = segments[0];
    const secondSegment = segments[1];

    if (!session) {
      if (!(topSegment === '(auth)' && secondSegment === 'login')) {
        router.replace('/(auth)/login');
      }
      return;
    }

    if (needsOnboarding) {
      if (!(topSegment === '(auth)' && secondSegment === 'onboarding')) {
        router.replace('/(auth)/onboarding');
      }
      return;
    }

    if (bootstrap && topSegment !== '(tabs)') {
      router.replace('/(tabs)');
    }
  }, [authReady, session, needsOnboarding, bootstrap, segments]);

  if (!authReady || (session && !bootstrap && !needsOnboarding && bootstrapLoading)) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator color={HUD.ember} size="large" />
        <Text style={styles.loadingText}>Syncing Phoenix OS...</Text>
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: HUD.bg },
      }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppSessionProvider>
        <StatusBar style="light" />
        <AuthNavigationGate />
      </AppSessionProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    backgroundColor: HUD.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
    color: HUD.textSecondary,
  },
});
