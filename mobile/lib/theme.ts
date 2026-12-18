import { Platform } from 'react-native';

export const HUD = {
  bg: '#09090B',
  card: '#111114',
  elevated: '#18181C',
  border: '#222228',
  borderHover: '#2E2E36',
  textPrimary: '#FAFAFA',
  textSecondary: '#A1A1AA',
  textMuted: '#71717A',
  ember: '#F97316',
  emberSoft: 'rgba(249, 115, 22, 0.14)',
  emberBorder: 'rgba(249, 115, 22, 0.35)',
  green: '#22C55E',
  greenSoft: 'rgba(34, 197, 94, 0.14)',
  greenBorder: 'rgba(34, 197, 94, 0.35)',
  red: '#EF4444',
  redSoft: 'rgba(239, 68, 68, 0.14)',
  redBorder: 'rgba(239, 68, 68, 0.35)',
} as const;

export const MONO_FONT = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});
