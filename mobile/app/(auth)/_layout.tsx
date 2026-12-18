import React from 'react';
import { Stack } from 'expo-router';
import { HUD } from '../../lib/theme';

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: HUD.bg },
        animation: 'fade',
      }}
    />
  );
}
