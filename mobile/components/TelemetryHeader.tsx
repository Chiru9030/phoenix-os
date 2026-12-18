import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Flame } from 'lucide-react-native';
import { HUD, MONO_FONT } from '../lib/theme';

interface Props {
  level: number;
  xp: number;
  xpToNext: number;
  streak: number;
  rank: number;
}

export function TelemetryHeader({ level, xp, xpToNext, streak, rank }: Props) {
  const ratio = xpToNext > 0 ? Math.min(1, Math.max(0, xp / xpToNext)) : 0;

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={styles.leftGroup}>
          <Text style={styles.lvlText}>LVL {level}</Text>
          <View style={styles.xpTrack}>
            <View style={[styles.xpFill, { width: `${Math.round(ratio * 100)}%` }]} />
          </View>
          <Text style={styles.xpNums}>
            {xp}/{xpToNext}
          </Text>
        </View>

        <View style={styles.rightGroup}>
          <View style={styles.streakBadge}>
            <Flame size={13} color={streak > 0 ? HUD.ember : HUD.textMuted} />
            <Text style={[styles.streakText, streak === 0 && styles.mutedText]}>
              Streak: {streak}d
            </Text>
          </View>
          <View style={styles.rankBadge}>
            <Text style={styles.rankText}>Rank {rank}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: HUD.bg,
    borderBottomWidth: 1,
    borderBottomColor: HUD.border,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  leftGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lvlText: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '700',
    color: HUD.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  xpTrack: {
    flex: 1,
    height: 4,
    backgroundColor: HUD.elevated,
    borderRadius: 2,
    overflow: 'hidden',
    maxWidth: 110,
  },
  xpFill: {
    height: '100%',
    backgroundColor: HUD.ember,
    borderRadius: 2,
  },
  xpNums: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    color: HUD.textMuted,
    fontVariant: ['tabular-nums'],
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  streakText: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '600',
    color: HUD.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  mutedText: {
    color: HUD.textMuted,
  },
  rankBadge: {
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  rankText: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '600',
    color: HUD.textSecondary,
    fontVariant: ['tabular-nums'],
  },
});
