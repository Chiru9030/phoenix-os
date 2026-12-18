import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { HUD, MONO_FONT } from '../lib/theme';
import type { BossRow } from '../lib/types';

export function BossCard({ boss }: { boss: BossRow }) {
  const hpPct =
    boss.max_hp > 0 ? Math.max(0, Math.min(100, Math.round((boss.current_hp / boss.max_hp) * 100))) : 0;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.label}>WEEKLY BOSS</Text>
        <Text style={styles.hpNums}>
          {boss.current_hp} / {boss.max_hp} HP
        </Text>
      </View>
      <Text style={styles.name}>{boss.name}</Text>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${hpPct}%` }]} />
      </View>
      <Text style={styles.sub}>Complete quests to deal damage</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: HUD.red,
  },
  hpNums: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    color: HUD.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  name: {
    fontSize: 15,
    fontWeight: '600',
    color: HUD.textPrimary,
  },
  track: {
    height: 6,
    backgroundColor: HUD.elevated,
    borderRadius: 3,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    backgroundColor: HUD.red,
    borderRadius: 3,
  },
  sub: {
    fontSize: 12,
    color: HUD.textMuted,
  },
});
