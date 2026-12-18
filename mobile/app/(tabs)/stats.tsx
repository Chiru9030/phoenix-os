import React, { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronDown, ChevronRight, Flame, Shield } from 'lucide-react-native';
import { TelemetryHeader } from '../../components/TelemetryHeader';
import { useAppSession } from '../../lib/session-context';
import { HUD, MONO_FONT } from '../../lib/theme';
import { STAT_LABELS } from '../../lib/types';

export default function StatsScreen() {
  const { bootstrap, refreshBootstrap } = useAppSession();
  const [refreshing, setRefreshing] = useState(false);
  const [showAllStats, setShowAllStats] = useState(false);

  async function onRefresh() {
    setRefreshing(true);
    await refreshBootstrap();
    setRefreshing(false);
  }

  if (!bootstrap) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.center}>
          <Text style={styles.emptyText}>Loading stats...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const { character, streak, pillars, player, rawStats } = bootstrap;
  const statsMap = rawStats ?? player.stats;
  const xpRatio = character.xpToNext > 0 ? Math.min(1, character.xp / character.xpToNext) : 0;
  const maxPillarScore = Math.max(10, ...pillars.map((p) => p.score));

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TelemetryHeader
        level={character.level}
        xp={character.xp}
        xpToNext={character.xpToNext}
        streak={streak.current}
        rank={character.rank}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={HUD.ember} />
        }>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.pageTitle}>{character.name}</Text>
            <Text style={styles.subTitle}>Track: {character.campaign.toUpperCase()}</Text>
          </View>
          <View style={styles.rankChip}>
            <Text style={styles.rankChipText}>RANK {character.rank}</Text>
          </View>
        </View>

        {/* Level & XP Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.sectionLabel}>LEVEL PROGRESSION</Text>
            <Text style={styles.monoHighlight}>LVL {character.level}</Text>
          </View>
          <View style={styles.xpBarTrack}>
            <View style={[styles.xpBarFill, { width: `${Math.round(xpRatio * 100)}%` }]} />
          </View>
          <View style={styles.metricsGrid}>
            <View style={styles.metricBox}>
              <Text style={styles.metricVal}>
                {character.xp} / {character.xpToNext}
              </Text>
              <Text style={styles.metricLabel}>CURRENT XP</Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={styles.metricVal}>{character.lifetimeXp}</Text>
              <Text style={styles.metricLabel}>LIFETIME XP</Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={styles.metricVal}>{character.gold}</Text>
              <Text style={styles.metricLabel}>GOLD</Text>
            </View>
          </View>
        </View>

        {/* Streak Summary */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>STREAK TELEMETRY</Text>
          <View style={styles.streakGrid}>
            <View style={styles.streakBox}>
              <View style={styles.streakIconRow}>
                <Flame size={15} color={streak.current > 0 ? HUD.ember : HUD.textMuted} />
                <Text style={styles.streakNum}>{streak.current}d</Text>
              </View>
              <Text style={styles.metricLabel}>CURRENT STREAK</Text>
            </View>
            <View style={styles.streakBox}>
              <Text style={styles.streakNum}>{streak.longest}d</Text>
              <Text style={styles.metricLabel}>BEST STREAK</Text>
            </View>
            <View style={styles.streakBox}>
              <View style={styles.streakIconRow}>
                <Shield size={14} color={HUD.textSecondary} />
                <Text style={styles.streakNum}>{streak.freezeTokens}</Text>
              </View>
              <Text style={styles.metricLabel}>FREEZES</Text>
            </View>
          </View>
        </View>

        {/* 4 Core Pillars */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>4 CORE PILLARS</Text>
          <View style={styles.pillarList}>
            {pillars.map((pillar) => {
              const barPct = Math.min(100, Math.round((pillar.score / maxPillarScore) * 100));
              return (
                <View key={pillar.key} style={styles.pillarRow}>
                  <View style={styles.pillarTop}>
                    <View>
                      <Text style={styles.pillarName}>{pillar.label}</Text>
                      <Text style={styles.pillarSub}>{pillar.subtitle}</Text>
                    </View>
                    <Text style={styles.pillarScore}>{Math.round(pillar.score)}</Text>
                  </View>
                  <View style={styles.pillarTrack}>
                    <View style={[styles.pillarFill, { width: `${Math.max(8, barPct)}%` }]} />
                  </View>
                </View>
              );
            })}
          </View>

          <Pressable
            style={styles.toggleRow}
            onPress={() => setShowAllStats((v) => !v)}>
            {showAllStats ? (
              <ChevronDown size={16} color={HUD.textSecondary} />
            ) : (
              <ChevronRight size={16} color={HUD.textSecondary} />
            )}
            <Text style={styles.toggleText}>View all 10 attributes</Text>
          </Pressable>

          {showAllStats ? (
            <View style={styles.attrGrid}>
              {STAT_LABELS.map((item) => (
                <View key={item.key} style={styles.attrItem}>
                  <Text style={styles.attrName}>{item.label}</Text>
                  <Text style={styles.attrVal}>{Math.round(statsMap[item.key] ?? 0)}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: HUD.bg,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    color: HUD.textSecondary,
    fontSize: 14,
  },
  scrollContent: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: HUD.textPrimary,
    letterSpacing: -0.4,
  },
  subTitle: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    color: HUD.textMuted,
    marginTop: 2,
  },
  rankChip: {
    backgroundColor: HUD.emberSoft,
    borderWidth: 1,
    borderColor: HUD.emberBorder,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  rankChipText: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    color: HUD.ember,
  },
  card: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 12,
    padding: 14,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionLabel: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: HUD.textSecondary,
  },
  monoHighlight: {
    fontFamily: MONO_FONT,
    fontSize: 13,
    fontWeight: '700',
    color: HUD.ember,
  },
  xpBarTrack: {
    height: 6,
    backgroundColor: HUD.elevated,
    borderRadius: 3,
    overflow: 'hidden',
  },
  xpBarFill: {
    height: '100%',
    backgroundColor: HUD.ember,
    borderRadius: 3,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  metricBox: {
    flex: 1,
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 8,
    padding: 10,
    gap: 3,
  },
  metricVal: {
    fontFamily: MONO_FONT,
    fontSize: 14,
    fontWeight: '700',
    color: HUD.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  metricLabel: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    color: HUD.textMuted,
  },
  streakGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  streakBox: {
    flex: 1,
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 8,
    padding: 10,
    gap: 4,
  },
  streakIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  streakNum: {
    fontFamily: MONO_FONT,
    fontSize: 16,
    fontWeight: '700',
    color: HUD.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  pillarList: {
    gap: 12,
  },
  pillarRow: {
    gap: 6,
  },
  pillarTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pillarName: {
    fontSize: 14,
    fontWeight: '600',
    color: HUD.textPrimary,
  },
  pillarSub: {
    fontSize: 11,
    color: HUD.textMuted,
  },
  pillarScore: {
    fontFamily: MONO_FONT,
    fontSize: 16,
    fontWeight: '700',
    color: HUD.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  pillarTrack: {
    height: 6,
    backgroundColor: HUD.elevated,
    borderRadius: 3,
    overflow: 'hidden',
  },
  pillarFill: {
    height: '100%',
    backgroundColor: HUD.ember,
    borderRadius: 3,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: HUD.border,
  },
  toggleText: {
    fontSize: 13,
    color: HUD.textSecondary,
    fontWeight: '500',
  },
  attrGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  attrItem: {
    width: '48%',
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  attrName: {
    fontSize: 12,
    color: HUD.textSecondary,
  },
  attrVal: {
    fontFamily: MONO_FONT,
    fontSize: 13,
    fontWeight: '700',
    color: HUD.textPrimary,
    fontVariant: ['tabular-nums'],
  },
});
