import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, Plus, Trash2 } from 'lucide-react-native';
import { TelemetryHeader } from '../../components/TelemetryHeader';
import { api } from '../../lib/api';
import { triggerImpact } from '../../lib/haptics';
import { useAppSession } from '../../lib/session-context';
import { HUD, MONO_FONT } from '../../lib/theme';
import { CampaignSlug, GoalRow, HabitRow, TRACK_OPTIONS } from '../../lib/types';

const DAY_LABELS = [
  { num: 1, label: 'M' },
  { num: 2, label: 'T' },
  { num: 3, label: 'W' },
  { num: 4, label: 'T' },
  { num: 5, label: 'F' },
  { num: 6, label: 'S' },
  { num: 7, label: 'S' },
];

export default function PlanScreen() {
  const { bootstrap, refreshBootstrap } = useAppSession();
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [habits, setHabits] = useState<HabitRow[]>([]);
  const [activeSlug, setActiveSlug] = useState<string>(
    bootstrap?.character.campaign ?? 'general',
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalType, setNewGoalType] = useState<'main' | 'side'>('main');
  const [savingGoal, setSavingGoal] = useState(false);

  const [newHabitTitle, setNewHabitTitle] = useState('');
  const [habitDays, setHabitDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [savingHabit, setSavingHabit] = useState(false);
  const [switchingTrack, setSwitchingTrack] = useState<string | null>(null);

  const loadPlanData = useCallback(async () => {
    setError(null);
    try {
      const [gRes, hRes] = await Promise.all([api.getGoals(), api.getHabits()]);
      setGoals(gRes.goals ?? []);
      setActiveSlug(gRes.activeCampaignSlug || bootstrap?.character.campaign || 'general');
      setHabits(hRes.habits ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load plan.');
    } finally {
      setLoading(false);
    }
  }, [bootstrap?.character.campaign]);

  useEffect(() => {
    void loadPlanData();
  }, [loadPlanData]);

  async function onRefresh() {
    setRefreshing(true);
    await Promise.all([loadPlanData(), refreshBootstrap()]);
    setRefreshing(false);
  }

  async function handleSwitchCampaign(slug: CampaignSlug) {
    if (slug === activeSlug || switchingTrack) return;
    setSwitchingTrack(slug);
    setError(null);
    try {
      await triggerImpact('light');
      await api.switchCampaign(slug);
      setActiveSlug(slug);
      await refreshBootstrap();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to switch track.');
    } finally {
      setSwitchingTrack(null);
    }
  }

  async function handleAddGoal() {
    const title = newGoalTitle.trim();
    if (title.length < 2 || savingGoal) return;
    setSavingGoal(true);
    setError(null);
    try {
      await triggerImpact('light');
      const res = await api.createGoal({ title, questType: newGoalType });
      setGoals((prev) => [res.goal, ...prev]);
      setNewGoalTitle('');
      void refreshBootstrap();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add goal.');
    } finally {
      setSavingGoal(false);
    }
  }

  async function handleCompleteGoal(goal: GoalRow) {
    const nextStatus = goal.status === 'done' ? 'active' : 'done';
    setGoals((prev) => prev.map((g) => (g.id === goal.id ? { ...g, status: nextStatus } : g)));
    try {
      await triggerImpact('medium');
      await api.updateGoalStatus(goal.id, nextStatus);
    } catch {
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? goal : g)));
    }
  }

  async function handleDeleteGoal(id: string) {
    const prev = goals;
    setGoals((cur) => cur.filter((g) => g.id !== id));
    try {
      await api.deleteGoal(id);
    } catch {
      setGoals(prev);
    }
  }

  function toggleHabitDay(dayNum: number) {
    setHabitDays((prev) => {
      if (prev.includes(dayNum)) {
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== dayNum);
      }
      return [...prev, dayNum].sort((a, b) => a - b);
    });
  }

  async function handleAddHabit() {
    const title = newHabitTitle.trim();
    if (title.length < 2 || savingHabit) return;
    setSavingHabit(true);
    setError(null);
    try {
      await triggerImpact('light');
      const res = await api.createHabit({
        title,
        questType: 'daily_challenge',
        daysOfWeek: habitDays,
      });
      setHabits((prev) => [res.habit, ...prev]);
      setNewHabitTitle('');
      void refreshBootstrap();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add habit.');
    } finally {
      setSavingHabit(false);
    }
  }

  async function handleToggleHabit(habit: HabitRow) {
    const nextActive = !habit.active;
    setHabits((prev) => prev.map((h) => (h.id === habit.id ? { ...h, active: nextActive } : h)));
    try {
      await triggerImpact('light');
      await api.toggleHabit(habit.id, nextActive);
    } catch {
      setHabits((prev) => prev.map((h) => (h.id === habit.id ? habit : h)));
    }
  }

  async function handleDeleteHabit(id: string) {
    const prev = habits;
    setHabits((cur) => cur.filter((h) => h.id !== id));
    try {
      await api.deleteHabit(id);
    } catch {
      setHabits(prev);
    }
  }

  const activeGoals = goals.filter((g) => g.status === 'active');
  const completedGoals = goals.filter((g) => g.status === 'done');

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {bootstrap ? (
        <TelemetryHeader
          level={bootstrap.character.level}
          xp={bootstrap.character.xp}
          xpToNext={bootstrap.character.xpToNext}
          streak={bootstrap.streak.current}
          rank={bootstrap.character.rank}
        />
      ) : null}

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={HUD.ember} />
          }>
        <Text style={styles.pageTitle}>Plan</Text>

        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {/* Active Track */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>EXECUTION TRACK</Text>
          <View style={styles.trackGrid}>
            {TRACK_OPTIONS.map((track) => {
              const isSelected = activeSlug === track.slug;
              const isBusy = switchingTrack === track.slug;
              return (
                <Pressable
                  key={track.slug}
                  style={[styles.trackChip, isSelected && styles.trackChipActive]}
                  onPress={() => handleSwitchCampaign(track.slug)}>
                  <View style={styles.trackHeaderRow}>
                    <Text style={[styles.trackName, isSelected && styles.trackNameActive]}>
                      {track.label}
                    </Text>
                    {isBusy ? (
                      <ActivityIndicator size="small" color={HUD.ember} />
                    ) : isSelected ? (
                      <Text style={styles.activeTag}>ACTIVE</Text>
                    ) : null}
                  </View>
                  <Text style={styles.trackSub}>{track.subtitle}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Goals */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>ACTIVE GOALS ({activeGoals.length})</Text>

          <View style={styles.inputRow}>
            <TextInput
              value={newGoalTitle}
              onChangeText={setNewGoalTitle}
              placeholder="Add target goal..."
              placeholderTextColor={HUD.textMuted}
              style={styles.input}
              onSubmitEditing={handleAddGoal}
            />
            <Pressable
              style={styles.typePill}
              onPress={() => setNewGoalType((t) => (t === 'main' ? 'side' : 'main'))}>
              <Text style={styles.typePillText}>{newGoalType.toUpperCase()}</Text>
            </Pressable>
            <Pressable
              style={[styles.addBtn, savingGoal && styles.btnDisabled]}
              onPress={handleAddGoal}
              disabled={savingGoal}>
              {savingGoal ? (
                <ActivityIndicator size="small" color="#09090B" />
              ) : (
                <Plus size={18} color="#09090B" />
              )}
            </Pressable>
          </View>

          {loading ? (
            <ActivityIndicator size="small" color={HUD.ember} style={styles.loader} />
          ) : activeGoals.length === 0 ? (
            <Text style={styles.emptyText}>No active goals yet. Add one above.</Text>
          ) : (
            <View style={styles.itemList}>
              {activeGoals.map((goal) => (
                <View key={goal.id} style={styles.rowItem}>
                  <Pressable style={styles.checkBox} onPress={() => handleCompleteGoal(goal)}>
                    <View style={styles.checkInner} />
                  </Pressable>
                  <View style={styles.rowContent}>
                    <Text style={styles.rowTitle}>{goal.title}</Text>
                    <Text style={styles.rowMeta}>{goal.quest_type.toUpperCase()}</Text>
                  </View>
                  <Pressable onPress={() => handleDeleteGoal(goal.id)} hitSlop={8}>
                    <Trash2 size={15} color={HUD.textMuted} />
                  </Pressable>
                </View>
              ))}
            </View>
          )}

          {completedGoals.length > 0 ? (
            <View style={styles.completedSection}>
              <Text style={styles.mutedSubheading}>Completed ({completedGoals.length})</Text>
              {completedGoals.slice(0, 5).map((goal) => (
                <View key={goal.id} style={styles.rowItem}>
                  <Pressable
                    style={[styles.checkBox, styles.checkBoxDone]}
                    onPress={() => handleCompleteGoal(goal)}>
                    <Check size={12} color="#09090B" />
                  </Pressable>
                  <Text style={[styles.rowTitle, styles.strikethrough]}>{goal.title}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {/* Habits */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>RECURRING HABITS ({habits.length})</Text>

          <View style={styles.inputRow}>
            <TextInput
              value={newHabitTitle}
              onChangeText={setNewHabitTitle}
              placeholder="Add recurring daily habit..."
              placeholderTextColor={HUD.textMuted}
              style={styles.input}
              onSubmitEditing={handleAddHabit}
            />
            <Pressable
              style={[styles.addBtn, savingHabit && styles.btnDisabled]}
              onPress={handleAddHabit}
              disabled={savingHabit}>
              {savingHabit ? (
                <ActivityIndicator size="small" color="#09090B" />
              ) : (
                <Plus size={18} color="#09090B" />
              )}
            </Pressable>
          </View>

          <View style={styles.dayRow}>
            {DAY_LABELS.map((d) => {
              const selected = habitDays.includes(d.num);
              return (
                <Pressable
                  key={d.num}
                  onPress={() => toggleHabitDay(d.num)}
                  style={[styles.dayPill, selected && styles.dayPillActive]}>
                  <Text style={[styles.dayText, selected && styles.dayTextActive]}>{d.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {loading ? null : habits.length === 0 ? (
            <Text style={styles.emptyText}>No recurring habits configured.</Text>
          ) : (
            <View style={styles.itemList}>
              {habits.map((habit) => (
                <View key={habit.id} style={styles.rowItem}>
                  <Pressable
                    style={[styles.habitStatePill, habit.active && styles.habitStateActive]}
                    onPress={() => handleToggleHabit(habit)}>
                    <Text
                      style={[
                        styles.habitStateText,
                        habit.active && styles.habitStateTextActive,
                      ]}>
                      {habit.active ? 'ON' : 'OFF'}
                    </Text>
                  </Pressable>
                  <View style={styles.rowContent}>
                    <Text style={[styles.rowTitle, !habit.active && styles.mutedTitle]}>
                      {habit.title}
                    </Text>
                    <Text style={styles.rowMeta}>
                      {habit.days_of_week.length === 7
                        ? 'EVERY DAY'
                        : `${habit.days_of_week.length} DAYS/WK`}
                    </Text>
                  </View>
                  <Pressable onPress={() => handleDeleteHabit(habit.id)} hitSlop={8}>
                    <Trash2 size={15} color={HUD.textMuted} />
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: HUD.bg,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: HUD.textPrimary,
    letterSpacing: -0.4,
  },
  errorBanner: {
    backgroundColor: HUD.redSoft,
    borderWidth: 1,
    borderColor: HUD.redBorder,
    borderRadius: 8,
    padding: 10,
  },
  errorText: {
    fontSize: 13,
    color: HUD.red,
  },
  card: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 12,
    padding: 14,
    gap: 12,
  },
  sectionLabel: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: HUD.textSecondary,
  },
  trackGrid: {
    gap: 8,
  },
  trackChip: {
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 8,
    padding: 11,
    gap: 3,
  },
  trackChipActive: {
    borderColor: HUD.ember,
    backgroundColor: HUD.emberSoft,
  },
  trackHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  trackName: {
    fontSize: 14,
    fontWeight: '600',
    color: HUD.textPrimary,
  },
  trackNameActive: {
    color: HUD.textPrimary,
  },
  activeTag: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    color: HUD.ember,
  },
  trackSub: {
    fontSize: 12,
    color: HUD.textSecondary,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  input: {
    flex: 1,
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: HUD.textPrimary,
  },
  typePill: {
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  typePillText: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    color: HUD.textSecondary,
  },
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: HUD.ember,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  loader: {
    paddingVertical: 8,
  },
  emptyText: {
    fontSize: 13,
    color: HUD.textMuted,
  },
  itemList: {
    gap: 10,
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  checkBox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: HUD.borderHover,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: HUD.elevated,
  },
  checkInner: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  checkBoxDone: {
    backgroundColor: HUD.green,
    borderColor: HUD.green,
  },
  rowContent: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 14,
    color: HUD.textPrimary,
    fontWeight: '500',
  },
  mutedTitle: {
    color: HUD.textMuted,
  },
  strikethrough: {
    flex: 1,
    color: HUD.textMuted,
    textDecorationLine: 'line-through',
  },
  rowMeta: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    color: HUD.textMuted,
  },
  completedSection: {
    borderTopWidth: 1,
    borderTopColor: HUD.border,
    paddingTop: 10,
    gap: 6,
  },
  mutedSubheading: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    color: HUD.textMuted,
  },
  dayRow: {
    flexDirection: 'row',
    gap: 6,
  },
  dayPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.border,
  },
  dayPillActive: {
    backgroundColor: HUD.emberSoft,
    borderColor: HUD.ember,
  },
  dayText: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '600',
    color: HUD.textMuted,
  },
  dayTextActive: {
    color: HUD.ember,
  },
  habitStatePill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.border,
  },
  habitStateActive: {
    backgroundColor: HUD.greenSoft,
    borderColor: HUD.greenBorder,
  },
  habitStateText: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    color: HUD.textMuted,
  },
  habitStateTextActive: {
    color: HUD.green,
  },
});
