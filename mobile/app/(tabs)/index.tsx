import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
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
import { router } from 'expo-router';
import { Plus, Sparkles } from 'lucide-react-native';
import { BossCard } from '../../components/BossCard';
import { BriefingCard } from '../../components/BriefingCard';
import { FocusBar } from '../../components/FocusBar';
import { CompletedQuestsSection, QuestGroup } from '../../components/QuestRow';
import { TelemetryHeader } from '../../components/TelemetryHeader';
import { api } from '../../lib/api';
import {
  PersistedFocusState,
  computeFocusElapsedSec,
  isVerifiedFocusSession,
  loadFocusState,
  saveFocusState,
} from '../../lib/focus';
import { triggerErrorHaptic, triggerImpact, triggerSuccessHaptic } from '../../lib/haptics';
import {
  cancelScheduledNotification,
  scheduleFocusEndNotification,
} from '../../lib/notifications';
import { useAppSession } from '../../lib/session-context';
import { HUD, MONO_FONT } from '../../lib/theme';
import type { QuestRow } from '../../lib/types';
import {
  getCachedBriefingUri,
  playAudioUri,
  stopActiveAudio,
  writeBriefingAudioCache,
} from '../../lib/voice';

export default function TodayScreen() {
  const { bootstrap, setBootstrap, refreshBootstrap, bootstrapError } = useAppSession();

  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err' | 'info'; text: string } | null>(null);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const [syncingGithub, setSyncingGithub] = useState(false);
  const [githubStatus, setGithubStatus] = useState<{ verified: boolean; text: string } | null>(
    null,
  );
  const [newQuestTitle, setNewQuestTitle] = useState('');
  const [creatingQuest, setCreatingQuest] = useState(false);
  const [suggestingQuests, setSuggestingQuests] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);

  const [focusState, setFocusState] = useState<PersistedFocusState | null>(null);
  const [displayRemainingSec, setDisplayRemainingSec] = useState(0);
  const autoCompletingRef = useRef(false);
  const pendingQuestIdsRef = useRef<Set<string>>(new Set());
  const inFlightCompletionsRef = useRef(0);

  const showToast = useCallback((kind: 'ok' | 'err' | 'info', text: string) => {
    setToast({ kind, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => () => stopActiveAudio(), []);

  useEffect(() => {
    let mounted = true;
    void loadFocusState().then((stored) => {
      if (!mounted || !stored) return;
      setFocusState(stored);
      setDisplayRemainingSec(computeFocusElapsedSec(stored).remainingSec);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && focusState) {
        setDisplayRemainingSec(computeFocusElapsedSec(focusState).remainingSec);
      }
    });
    return () => sub.remove();
  }, [focusState]);

  const completeQuestOptimistic = useCallback(
    async (
      quest: QuestRow,
      focusOpts?: { focusDurationSec?: number; focusReachedZero?: boolean },
    ) => {
      if (!bootstrap || pendingQuestIdsRef.current.has(quest.id)) return;
      pendingQuestIdsRef.current.add(quest.id);
      inFlightCompletionsRef.current += 1;

      const hasFocus =
        focusOpts?.focusDurationSec !== undefined || focusOpts?.focusReachedZero !== undefined;
      const elapsedSec = focusOpts?.focusDurationSec ?? 0;
      const reachedZero = Boolean(focusOpts?.focusReachedZero);
      const focusVerified = hasFocus && isVerifiedFocusSession(elapsedSec, reachedZero);
      const focusMinutes = focusVerified ? Math.max(1, Math.round(elapsedSec / 60)) : null;
      const prevFocusMinutes = bootstrap.verifiedFocus[quest.id];

      void triggerImpact('medium');

      setBootstrap((cur) => {
        if (!cur) return cur;
        const nextQuests = cur.quests.map((item) =>
          item.id === quest.id ? { ...item, status: 'completed' as const } : item,
        );
        const nextVerified = { ...cur.verifiedFocus };
        if (focusVerified && focusMinutes !== null) nextVerified[quest.id] = focusMinutes;
        return {
          ...cur,
          quests: nextQuests,
          verifiedFocus: nextVerified,
          character: { ...cur.character, xp: cur.character.xp + quest.xp_reward },
          todayStats: {
            ...cur.todayStats,
            completed: nextQuests.filter((q) => q.status === 'completed').length,
            xpToday: cur.todayStats.xpToday + quest.xp_reward,
          },
        };
      });

      try {
        const result = await api.completeQuest(quest.id, focusOpts);
        if (result.progress.leveledUp || result.bosses.damaged.some((b) => b.defeated)) {
          void triggerSuccessHaptic();
        }
        if (hasFocus && !result.verifiedFocus) {
          showToast('info', 'Quest completed (focus under 5m — logged as standard completion)');
        } else if (result.verifiedFocus && result.focusMinutes) {
          showToast('ok', `Verified Focus · ${result.focusMinutes}m (+${result.xp.final} XP)`);
        } else {
          showToast('ok', `Completed (+${result.xp.final} XP)`);
        }
      } catch (err) {
        // Revert only this quest so concurrent optimistic completions stay intact
        setBootstrap((cur) => {
          if (!cur) return cur;
          const nextQuests = cur.quests.map((item) =>
            item.id === quest.id ? { ...item, status: 'pending' as const } : item,
          );
          const nextVerified = { ...cur.verifiedFocus };
          if (prevFocusMinutes !== undefined) nextVerified[quest.id] = prevFocusMinutes;
          else delete nextVerified[quest.id];
          return {
            ...cur,
            quests: nextQuests,
            verifiedFocus: nextVerified,
            character: { ...cur.character, xp: Math.max(0, cur.character.xp - quest.xp_reward) },
            todayStats: {
              ...cur.todayStats,
              completed: nextQuests.filter((q) => q.status === 'completed').length,
              xpToday: Math.max(0, cur.todayStats.xpToday - quest.xp_reward),
            },
          };
        });
        void triggerErrorHaptic();
        showToast('err', err instanceof Error ? err.message : 'Unable to complete quest.');
      } finally {
        pendingQuestIdsRef.current.delete(quest.id);
        inFlightCompletionsRef.current = Math.max(0, inFlightCompletionsRef.current - 1);
        if (inFlightCompletionsRef.current === 0) {
          void refreshBootstrap();
        }
      }
    },
    [bootstrap, refreshBootstrap, setBootstrap, showToast],
  );

  useEffect(() => {
    if (!focusState?.isRunning) return;
    const tick = () => {
      const { remainingSec, elapsedSec, reachedZero } = computeFocusElapsedSec(focusState);
      setDisplayRemainingSec(remainingSec);
      if (reachedZero && !autoCompletingRef.current) {
        autoCompletingRef.current = true;
        const target = bootstrap?.quests.find((q) => q.id === focusState.questId);
        void cancelScheduledNotification(focusState.notificationId);
        setFocusState(null);
        void saveFocusState(null);
        void triggerSuccessHaptic();
        if (target?.status === 'pending') {
          void completeQuestOptimistic(target, {
            focusDurationSec: Math.max(focusState.durationSec, elapsedSec),
            focusReachedZero: true,
          }).finally(() => {
            autoCompletingRef.current = false;
          });
        } else {
          autoCompletingRef.current = false;
          showToast('ok', 'Focus block complete!');
        }
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [bootstrap?.quests, completeQuestOptimistic, focusState, showToast]);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshBootstrap();
    setRefreshing(false);
  };

  const openFocusBar = async (quest: QuestRow, minutes = 25, autoStart = false) => {
    if (focusState?.notificationId) void cancelScheduledNotification(focusState.notificationId);
    const durationSec = minutes * 60;
    const endTimestamp = autoStart ? Date.now() + durationSec * 1000 : null;
    const notificationId =
      autoStart && endTimestamp
        ? await scheduleFocusEndNotification(quest.title, endTimestamp)
        : null;
    const next: PersistedFocusState = {
      questId: quest.id,
      title: quest.title,
      durationSec,
      endTimestamp,
      pausedRemainingSec: durationSec,
      isRunning: autoStart,
      notificationId,
    };
    await triggerImpact('light');
    setFocusState(next);
    setDisplayRemainingSec(durationSec);
    await saveFocusState(next);
  };

  const handleSelectFocusPreset = async (minutes: number) => {
    if (!focusState || focusState.isRunning) return;
    const durationSec = minutes * 60;
    const next = { ...focusState, durationSec, pausedRemainingSec: durationSec, endTimestamp: null };
    setFocusState(next);
    setDisplayRemainingSec(durationSec);
    await saveFocusState(next);
  };

  const handleStartOrResumeFocus = async () => {
    if (!focusState || focusState.isRunning) return;
    const remaining = Math.max(1, displayRemainingSec || focusState.pausedRemainingSec);
    const endTimestamp = Date.now() + remaining * 1000;
    const notificationId = await scheduleFocusEndNotification(focusState.title, endTimestamp);
    const next = { ...focusState, endTimestamp, pausedRemainingSec: remaining, isRunning: true, notificationId };
    await triggerImpact('medium');
    setFocusState(next);
    await saveFocusState(next);
  };

  const handlePauseFocus = async () => {
    if (!focusState?.isRunning) return;
    const { remainingSec } = computeFocusElapsedSec(focusState);
    await cancelScheduledNotification(focusState.notificationId);
    const next = { ...focusState, endTimestamp: null, pausedRemainingSec: remainingSec, isRunning: false, notificationId: null };
    await triggerImpact('light');
    setFocusState(next);
    setDisplayRemainingSec(remainingSec);
    await saveFocusState(next);
  };

  const handleCancelFocus = async () => {
    if (!focusState) return;
    await cancelScheduledNotification(focusState.notificationId);
    setFocusState(null);
    setDisplayRemainingSec(0);
    await saveFocusState(null);
  };

  const handleFinishFocusEarly = async () => {
    if (!focusState || !bootstrap) return;
    const { elapsedSec, reachedZero } = computeFocusElapsedSec(focusState);
    await cancelScheduledNotification(focusState.notificationId);
    const target = bootstrap.quests.find((q) => q.id === focusState.questId);
    setFocusState(null);
    setDisplayRemainingSec(0);
    await saveFocusState(null);
    if (target?.status === 'pending') {
      await completeQuestOptimistic(target, { focusDurationSec: elapsedSec, focusReachedZero: reachedZero });
    }
  };

  const handleListenBriefing = async () => {
    if (!bootstrap) return;
    if (voicePlaying) {
      stopActiveAudio();
      setVoicePlaying(false);
      return;
    }
    const text =
      bootstrap.briefing?.narrative || 'Execute your highest priority quest first. Keep momentum clean.';
    const voice = bootstrap.voicePreset || 'christopher';
    const key = `${voice}:${text}`;
    const cached = getCachedBriefingUri(key);
    if (cached) {
      setVoicePlaying(true);
      await playAudioUri(cached, () => setVoicePlaying(false)).catch(() => {
        setVoicePlaying(false);
        showToast('err', 'Audio playback failed.');
      });
      return;
    }
    setVoiceLoading(true);
    try {
      const res = await api.fetchBriefingAudio(text, voice);
      if (res.source !== 'gemini-tts' || !res.audioBase64) {
        showToast('info', res.error || 'Voice synthesis unavailable right now.');
        return;
      }
      const uri = writeBriefingAudioCache(key, res.audioBase64, res.mimeType);
      setVoicePlaying(true);
      await playAudioUri(uri, () => setVoicePlaying(false));
    } catch (err) {
      setVoicePlaying(false);
      showToast('err', err instanceof Error ? err.message : 'Unable to play briefing audio.');
    } finally {
      setVoiceLoading(false);
    }
  };

  const handleSyncGithub = async () => {
    if (!bootstrap || syncingGithub) return;
    setSyncingGithub(true);
    try {
      await triggerImpact('light');
      const res = await api.syncGithub(bootstrap.githubUsername);
      setGithubStatus({
        verified: res.verified,
        text: res.verified
          ? `${res.count} commit${res.count === 1 ? '' : 's'} synced today`
          : 'No public commits yet today',
      });
      if (res.verified || res.xpAwarded > 0) void refreshBootstrap();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'GitHub sync failed.');
    } finally {
      setSyncingGithub(false);
    }
  };

  const handleCreateQuest = async () => {
    const title = newQuestTitle.trim();
    if (title.length < 2 || creatingQuest) return;
    setCreatingQuest(true);
    try {
      await triggerImpact('light');
      const res = await api.createQuest({ title, type: 'side' });
      setBootstrap((cur) =>
        cur
          ? {
              ...cur,
              quests: [...cur.quests, res.quest],
              todayStats: { ...cur.todayStats, total: cur.todayStats.total + 1 },
            }
          : cur,
      );
      setNewQuestTitle('');
      void refreshBootstrap();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to create quest.');
    } finally {
      setCreatingQuest(false);
    }
  };

  const handleSuggestQuests = async () => {
    if (suggestingQuests || !bootstrap) return;
    setSuggestingQuests(true);
    try {
      await triggerImpact('light');
      const res = await api.suggestQuests(
        newQuestTitle.trim() || `Generate crisp quests for ${bootstrap.character.campaign}`,
      );
      if (res.quests.length > 0) {
        setNewQuestTitle('');
        await refreshBootstrap();
        showToast('ok', `Added ${res.quests.length} tactical quest(s)`);
      } else {
        showToast('info', res.message || 'No additional quests suggested.');
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'AI suggestion failed.');
    } finally {
      setSuggestingQuests(false);
    }
  };

  const handleDeleteQuest = async (id: string) => {
    if (!bootstrap) return;
    const removed = bootstrap.quests.find((q) => q.id === id);
    if (!removed) return;
    setBootstrap((cur) =>
      cur
        ? {
            ...cur,
            quests: cur.quests.filter((q) => q.id !== id),
            todayStats: { ...cur.todayStats, total: Math.max(0, cur.todayStats.total - 1) },
          }
        : cur,
    );
    try {
      await api.deleteQuest(id);
    } catch {
      setBootstrap((cur) =>
        cur
          ? {
              ...cur,
              quests: [...cur.quests, removed],
              todayStats: { ...cur.todayStats, total: cur.todayStats.total + 1 },
            }
          : cur,
      );
      showToast('err', 'Failed to delete quest.');
    }
  };

  const quests = bootstrap?.quests ?? [];
  const mainPending = useMemo(
    () => quests.filter((q) => q.status === 'pending' && (q.quest_type === 'main' || q.quest_type === 'boss_fight')),
    [quests],
  );
  const sidePending = useMemo(
    () => quests.filter((q) => q.status === 'pending' && q.quest_type === 'side'),
    [quests],
  );
  const habitPending = useMemo(
    () => quests.filter((q) => q.status === 'pending' && q.quest_type === 'daily_challenge'),
    [quests],
  );
  const completedQuests = useMemo(() => quests.filter((q) => q.status === 'completed'), [quests]);
  const hasCodePending = useMemo(
    () => quests.some((q) => q.status === 'pending' && q.tags.some((t) => /code|build/i.test(t))),
    [quests],
  );
  const recoveryQuest = sidePending[0] ?? habitPending[0] ?? mainPending[0] ?? null;
  const showRecoveryBanner = Boolean(
    bootstrap &&
      recoveryQuest &&
      bootstrap.streak.current === 0 &&
      (bootstrap.streak.longest > 0 || bootstrap.streak.freezeTokens < 2 || completedQuests.length > 0),
  );

  if (!bootstrap) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.center}>
          {bootstrapError ? (
            <>
              <Text style={styles.errorText}>{bootstrapError}</Text>
              <Pressable style={styles.retryBtn} onPress={() => void refreshBootstrap()}>
                <Text style={styles.retryText}>Retry Sync</Text>
              </Pressable>
            </>
          ) : (
            <ActivityIndicator color={HUD.ember} size="large" />
          )}
        </View>
      </SafeAreaView>
    );
  }

  const { character, streak, briefing, boss, todayStats, verifiedFocus, githubUsername } = bootstrap;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TelemetryHeader
        level={character.level}
        xp={character.xp}
        xpToNext={character.xpToNext}
        streak={streak.current}
        rank={character.rank}
      />

      {focusState ? (
        <FocusBar
          focusState={focusState}
          displayRemainingSec={displayRemainingSec}
          onSelectPreset={(m) => void handleSelectFocusPreset(m)}
          onStartOrResume={() => void handleStartOrResumeFocus()}
          onPause={() => void handlePauseFocus()}
          onFinishEarly={() => void handleFinishFocusEarly()}
          onCancel={() => void handleCancelFocus()}
        />
      ) : null}

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={HUD.ember} />
          }>
          {toast ? (
            <View
              style={[
                styles.toast,
                toast.kind === 'ok' ? styles.toastOk : toast.kind === 'err' ? styles.toastErr : styles.toastInfo,
              ]}>
              <Text
                style={[
                  styles.toastText,
                  toast.kind === 'ok' ? styles.textGreen : toast.kind === 'err' ? styles.textRed : styles.textMuted,
                ]}>
                {toast.text}
              </Text>
            </View>
          ) : null}

          <View style={styles.summaryRow}>
            <View>
              <Text style={styles.heading}>Today</Text>
              <Text style={styles.dateMeta}>
                {bootstrap.today} · {character.campaign.toUpperCase()}
              </Text>
            </View>
            <View style={styles.progressPill}>
              <Text style={styles.progressText}>
                {todayStats.completed} / {todayStats.total} Done · +{todayStats.xpToday} XP
              </Text>
            </View>
          </View>

          <BriefingCard
            narrative={briefing?.narrative || 'Prioritize your Main Quest first. Complete one deep block cleanly.'}
            voiceLoading={voiceLoading}
            voicePlaying={voicePlaying}
            onListen={() => void handleListenBriefing()}
            githubUsername={githubUsername}
            syncingGithub={syncingGithub}
            githubStatus={githubStatus}
            onSyncGithub={() => void handleSyncGithub()}
            showConnectGithubHint={!githubUsername && hasCodePending}
            onOpenSettings={() => router.push('/(tabs)/settings')}
            showRecoveryBanner={showRecoveryBanner}
            onStartRecoveryFocus={() => recoveryQuest && void openFocusBar(recoveryQuest, 15, true)}
          />

          <QuestGroup
            label="MAIN QUEST"
            quests={mainPending}
            highlightEmber
            allowFocus
            activeFocusQuestId={focusState?.questId ?? null}
            onComplete={(q) => void completeQuestOptimistic(q)}
            onFocus={(q) => void openFocusBar(q, 25, false)}
            onDelete={(id) => void handleDeleteQuest(id)}
          />
          <QuestGroup
            label="SIDE QUESTS"
            quests={sidePending}
            allowFocus
            activeFocusQuestId={focusState?.questId ?? null}
            onComplete={(q) => void completeQuestOptimistic(q)}
            onFocus={(q) => void openFocusBar(q, 25, false)}
            onDelete={(id) => void handleDeleteQuest(id)}
          />
          <QuestGroup
            label="DAILY HABITS"
            quests={habitPending}
            allowFocus={false}
            activeFocusQuestId={null}
            onComplete={(q) => void completeQuestOptimistic(q)}
            onFocus={() => {}}
            onDelete={(id) => void handleDeleteQuest(id)}
          />

          <View style={styles.addRow}>
            <TextInput
              value={newQuestTitle}
              onChangeText={setNewQuestTitle}
              placeholder="+ Add a quest for today..."
              placeholderTextColor={HUD.textMuted}
              style={styles.addInput}
              onSubmitEditing={() => void handleCreateQuest()}
            />
            <Pressable
              style={[styles.addBtn, creatingQuest && styles.disabled]}
              onPress={() => void handleCreateQuest()}
              disabled={creatingQuest}>
              {creatingQuest ? <ActivityIndicator size="small" color="#09090B" /> : <Plus size={18} color="#09090B" />}
            </Pressable>
            <Pressable
              style={[styles.aiBtn, suggestingQuests && styles.disabled]}
              onPress={() => void handleSuggestQuests()}
              disabled={suggestingQuests}>
              {suggestingQuests ? <ActivityIndicator size="small" color={HUD.ember} /> : <Sparkles size={16} color={HUD.ember} />}
            </Pressable>
          </View>

          <CompletedQuestsSection
            quests={completedQuests}
            verifiedFocus={verifiedFocus}
            expanded={showCompleted}
            onToggle={() => setShowCompleted((v) => !v)}
          />

          {boss ? <BossCard boss={boss} /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: HUD.bg },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  errorText: { color: HUD.red, fontSize: 14, textAlign: 'center' },
  retryBtn: { backgroundColor: HUD.ember, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10 },
  retryText: { fontWeight: '700', color: '#09090B' },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 32 },
  toast: { borderRadius: 8, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9 },
  toastOk: { backgroundColor: HUD.greenSoft, borderColor: HUD.greenBorder },
  toastErr: { backgroundColor: HUD.redSoft, borderColor: HUD.redBorder },
  toastInfo: { backgroundColor: HUD.elevated, borderColor: HUD.border },
  toastText: { fontSize: 12, fontWeight: '600' },
  textGreen: { color: HUD.green },
  textRed: { color: HUD.red },
  textMuted: { color: HUD.textSecondary },
  summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  heading: { fontSize: 22, fontWeight: '700', color: HUD.textPrimary, letterSpacing: -0.4 },
  dateMeta: { fontFamily: MONO_FONT, fontSize: 11, color: HUD.textMuted, marginTop: 2 },
  progressPill: { backgroundColor: HUD.card, borderWidth: 1, borderColor: HUD.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  progressText: { fontFamily: MONO_FONT, fontSize: 11, fontWeight: '600', color: HUD.textPrimary, fontVariant: ['tabular-nums'] },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addInput: { flex: 1, backgroundColor: HUD.elevated, borderWidth: 1, borderColor: HUD.border, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: HUD.textPrimary },
  addBtn: { width: 40, height: 40, borderRadius: 9, backgroundColor: HUD.ember, alignItems: 'center', justifyContent: 'center' },
  aiBtn: { width: 40, height: 40, borderRadius: 9, backgroundColor: HUD.card, borderWidth: 1, borderColor: HUD.border, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.6 },
});
