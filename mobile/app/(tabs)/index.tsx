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
import {
  Check,
  ChevronDown,
  ChevronRight,
  Flame,
  GitCommit,
  Pause,
  Play,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react-native';
import { TelemetryHeader } from '../../components/TelemetryHeader';
import { api } from '../../lib/api';
import {
  PersistedFocusState,
  computeFocusElapsedSec,
  formatCountdown,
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
import { BootstrapResponse, QuestRow } from '../../lib/types';
import {
  getCachedBriefingUri,
  playAudioUri,
  stopActiveAudio,
  writeBriefingAudioCache,
} from '../../lib/voice';

const FOCUS_PRESETS_MIN = [15, 25, 45];

export default function TodayScreen() {
  const { bootstrap, setBootstrap, refreshBootstrap, bootstrapError } = useAppSession();

  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err' | 'info'; text: string } | null>(null);

  // Voice playback state
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voicePlaying, setVoicePlaying] = useState(false);

  // GitHub sync state
  const [syncingGithub, setSyncingGithub] = useState(false);
  const [githubStatus, setGithubStatus] = useState<{ verified: boolean; text: string } | null>(
    null,
  );

  // Inline quest creation & AI suggest
  const [newQuestTitle, setNewQuestTitle] = useState('');
  const [creatingQuest, setCreatingQuest] = useState(false);
  const [suggestingQuests, setSuggestingQuests] = useState(false);

  // Completed collapsible
  const [showCompleted, setShowCompleted] = useState(false);

  // Focus timer state (persisted in AsyncStorage + lock-screen safe endTimestamp)
  const [focusState, setFocusState] = useState<PersistedFocusState | null>(null);
  const [displayRemainingSec, setDisplayRemainingSec] = useState(0);
  const autoCompletingRef = useRef(false);
  const pendingQuestIdsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((kind: 'ok' | 'err' | 'info', text: string) => {
    setToast({ kind, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Stop active voice playback when screen unmounts
  useEffect(() => {
    return () => {
      stopActiveAudio();
    };
  }, []);

  // Hydrate persisted focus timer on mount
  useEffect(() => {
    let mounted = true;
    void loadFocusState().then((stored) => {
      if (!mounted || !stored) return;
      setFocusState(stored);
      const { remainingSec } = computeFocusElapsedSec(stored);
      setDisplayRemainingSec(remainingSec);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Keep focus countdown accurate across background/lock-screen transitions
  const syncFocusFromClock = useCallback((state: PersistedFocusState | null) => {
    if (!state) return;
    const { remainingSec } = computeFocusElapsedSec(state);
    setDisplayRemainingSec(remainingSec);
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        syncFocusFromClock(focusState);
      }
    });
    return () => sub.remove();
  }, [focusState, syncFocusFromClock]);

  const completeQuestOptimistic = useCallback(
    async (
      quest: QuestRow,
      focusOpts?: { focusDurationSec?: number; focusReachedZero?: boolean },
    ) => {
      if (!bootstrap || pendingQuestIdsRef.current.has(quest.id)) return;
      pendingQuestIdsRef.current.add(quest.id);

      const snapshot: BootstrapResponse = {
        ...bootstrap,
        quests: bootstrap.quests.map((q) => ({ ...q })),
        verifiedFocus: { ...bootstrap.verifiedFocus },
        character: { ...bootstrap.character },
        todayStats: { ...bootstrap.todayStats },
      };

      const hasFocus =
        focusOpts?.focusDurationSec !== undefined || focusOpts?.focusReachedZero !== undefined;
      const elapsedSec = focusOpts?.focusDurationSec ?? 0;
      const reachedZero = Boolean(focusOpts?.focusReachedZero);
      const focusVerified = hasFocus && isVerifiedFocusSession(elapsedSec, reachedZero);
      const focusMinutes = focusVerified
        ? Math.max(1, Math.round(elapsedSec / 60))
        : null;

      void triggerImpact('medium');

      // Instant 0ms optimistic UI transition
      setBootstrap((cur) => {
        if (!cur) return cur;
        const nextQuests = cur.quests.map((item) =>
          item.id === quest.id ? { ...item, status: 'completed' as const } : item,
        );
        const nextCompleted = nextQuests.filter((q) => q.status === 'completed').length;
        const nextXpToday = cur.todayStats.xpToday + quest.xp_reward;
        const nextCharXp = cur.character.xp + quest.xp_reward;
        const nextVerified = { ...cur.verifiedFocus };
        if (focusVerified && focusMinutes !== null) {
          nextVerified[quest.id] = focusMinutes;
        }
        return {
          ...cur,
          quests: nextQuests,
          verifiedFocus: nextVerified,
          character: {
            ...cur.character,
            xp: nextCharXp,
          },
          todayStats: {
            ...cur.todayStats,
            completed: nextCompleted,
            xpToday: nextXpToday,
          },
        };
      });

      try {
        const result = await api.completeQuest(quest.id, focusOpts);
        if (result.progress.leveledUp || result.bosses.damaged.some((b) => b.defeated)) {
          void triggerSuccessHaptic();
        }
        if (hasFocus && !result.verifiedFocus) {
          showToast(
            'info',
            'Quest completed (focus under 5m — logged as standard completion)',
          );
        } else if (result.verifiedFocus && result.focusMinutes) {
          showToast(
            'ok',
            `Verified Focus · ${result.focusMinutes}m (+${result.xp.final} XP)`,
          );
        } else {
          showToast('ok', `Completed (+${result.xp.final} XP)`);
        }
        void refreshBootstrap();
      } catch (err) {
        // Clean rollback on failure
        setBootstrap(snapshot);
        void triggerErrorHaptic();
        showToast('err', err instanceof Error ? err.message : 'Unable to complete quest.');
      } finally {
        pendingQuestIdsRef.current.delete(quest.id);
      }
    },
    [bootstrap, refreshBootstrap, setBootstrap, showToast],
  );

  // Tick timer every second while running & auto-complete at 00:00
  useEffect(() => {
    if (!focusState || !focusState.isRunning) return;

    const handleTick = () => {
      const { remainingSec, elapsedSec, reachedZero } = computeFocusElapsedSec(focusState);
      setDisplayRemainingSec(remainingSec);

      if (reachedZero && !autoCompletingRef.current) {
        autoCompletingRef.current = true;
        const targetQuest = bootstrap?.quests.find((q) => q.id === focusState.questId);
        void cancelScheduledNotification(focusState.notificationId);
        setFocusState(null);
        void saveFocusState(null);
        void triggerSuccessHaptic();

        if (targetQuest && targetQuest.status === 'pending') {
          void completeQuestOptimistic(targetQuest, {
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

    handleTick();
    const timer = setInterval(handleTick, 1000);
    return () => clearInterval(timer);
  }, [bootstrap?.quests, completeQuestOptimistic, focusState, showToast]);

  async function onRefresh() {
    setRefreshing(true);
    await refreshBootstrap();
    setRefreshing(false);
  }

  async function openFocusBar(quest: QuestRow, minutes = 25, autoStart = false) {
    if (focusState?.notificationId) {
      void cancelScheduledNotification(focusState.notificationId);
    }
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
  }

  async function handleSelectFocusPreset(minutes: number) {
    if (!focusState || focusState.isRunning) return;
    const durationSec = minutes * 60;
    const next: PersistedFocusState = {
      ...focusState,
      durationSec,
      pausedRemainingSec: durationSec,
      endTimestamp: null,
    };
    setFocusState(next);
    setDisplayRemainingSec(durationSec);
    await saveFocusState(next);
  }

  async function handleStartOrResumeFocus() {
    if (!focusState || focusState.isRunning) return;
    const remaining = Math.max(1, displayRemainingSec || focusState.pausedRemainingSec);
    const endTimestamp = Date.now() + remaining * 1000;
    const notificationId = await scheduleFocusEndNotification(focusState.title, endTimestamp);
    const next: PersistedFocusState = {
      ...focusState,
      endTimestamp,
      pausedRemainingSec: remaining,
      isRunning: true,
      notificationId,
    };
    await triggerImpact('medium');
    setFocusState(next);
    await saveFocusState(next);
  }

  async function handlePauseFocus() {
    if (!focusState || !focusState.isRunning) return;
    const { remainingSec } = computeFocusElapsedSec(focusState);
    await cancelScheduledNotification(focusState.notificationId);
    const next: PersistedFocusState = {
      ...focusState,
      endTimestamp: null,
      pausedRemainingSec: remainingSec,
      isRunning: false,
      notificationId: null,
    };
    await triggerImpact('light');
    setFocusState(next);
    setDisplayRemainingSec(remainingSec);
    await saveFocusState(next);
  }

  async function handleCancelFocus() {
    if (!focusState) return;
    await cancelScheduledNotification(focusState.notificationId);
    setFocusState(null);
    setDisplayRemainingSec(0);
    await saveFocusState(null);
  }

  async function handleFinishFocusEarly() {
    if (!focusState || !bootstrap) return;
    const { elapsedSec, reachedZero } = computeFocusElapsedSec(focusState);
    await cancelScheduledNotification(focusState.notificationId);
    const targetQuest = bootstrap.quests.find((q) => q.id === focusState.questId);
    setFocusState(null);
    setDisplayRemainingSec(0);
    await saveFocusState(null);

    if (targetQuest && targetQuest.status === 'pending') {
      await completeQuestOptimistic(targetQuest, {
        focusDurationSec: elapsedSec,
        focusReachedZero: reachedZero,
      });
    }
  }

  async function handleListenBriefing() {
    if (!bootstrap) return;
    if (voicePlaying) {
      stopActiveAudio();
      setVoicePlaying(false);
      return;
    }

    const text =
      bootstrap.briefing?.narrative ||
      'Execute your highest priority quest first. Keep momentum clean.';
    const voice = bootstrap.voicePreset || 'christopher';
    const cacheKey = `${voice}:${text}`;

    const cachedUri = getCachedBriefingUri(cacheKey);
    if (cachedUri) {
      setVoicePlaying(true);
      try {
        await playAudioUri(cachedUri, () => setVoicePlaying(false));
      } catch {
        setVoicePlaying(false);
        showToast('err', 'Audio playback failed.');
      }
      return;
    }

    setVoiceLoading(true);
    try {
      const res = await api.fetchBriefingAudio(text, voice);
      if (res.source !== 'gemini-tts' || !res.audioBase64) {
        showToast('info', res.error || 'Voice synthesis unavailable right now.');
        return;
      }
      const uri = writeBriefingAudioCache(cacheKey, res.audioBase64, res.mimeType);
      setVoicePlaying(true);
      await playAudioUri(uri, () => setVoicePlaying(false));
    } catch (err) {
      setVoicePlaying(false);
      showToast('err', err instanceof Error ? err.message : 'Unable to play briefing audio.');
    } finally {
      setVoiceLoading(false);
    }
  }

  async function handleSyncGithub() {
    if (!bootstrap || syncingGithub) return;
    setSyncingGithub(true);
    try {
      await triggerImpact('light');
      const res = await api.syncGithub(bootstrap.githubUsername);
      const statusText = res.verified
        ? `${res.count} commit${res.count === 1 ? '' : 's'} synced today`
        : 'No public commits yet today';
      setGithubStatus({ verified: res.verified, text: statusText });
      if (res.verified || res.xpAwarded > 0) {
        void refreshBootstrap();
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'GitHub sync failed.');
    } finally {
      setSyncingGithub(false);
    }
  }

  async function handleCreateQuest() {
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
  }

  async function handleSuggestQuests() {
    if (suggestingQuests || !bootstrap) return;
    setSuggestingQuests(true);
    try {
      await triggerImpact('light');
      const prompt = newQuestTitle.trim() || `Generate crisp quests for ${bootstrap.character.campaign}`;
      const res = await api.suggestQuests(prompt);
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
  }

  async function handleDeleteQuest(id: string) {
    if (!bootstrap) return;
    const prev = bootstrap;
    setBootstrap((cur) =>
      cur
        ? {
            ...cur,
            quests: cur.quests.filter((q) => q.id !== id),
            todayStats: {
              ...cur.todayStats,
              total: Math.max(0, cur.todayStats.total - 1),
            },
          }
        : cur,
    );
    try {
      await api.deleteQuest(id);
    } catch {
      setBootstrap(prev);
      showToast('err', 'Failed to delete quest.');
    }
  }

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
  const completedQuests = useMemo(
    () => quests.filter((q) => q.status === 'completed'),
    [quests],
  );

  const hasCodePendingQuest = useMemo(
    () =>
      quests.some(
        (q) =>
          q.status === 'pending' &&
          q.tags.some((t) => t.toLowerCase().includes('code') || t.toLowerCase().includes('build')),
      ),
    [quests],
  );

  const showRecoveryBanner = useMemo(() => {
    if (!bootstrap) return false;
    const hasPending = mainPending.length + sidePending.length + habitPending.length > 0;
    const hasPriorActivity =
      bootstrap.streak.longest > 0 ||
      bootstrap.streak.freezeTokens < 2 ||
      completedQuests.length > 0;
    return bootstrap.streak.current === 0 && hasPriorActivity && hasPending;
  }, [bootstrap, completedQuests.length, habitPending.length, mainPending.length, sidePending.length]);

  const shortestRecoveryQuest = useMemo(() => {
    return sidePending[0] ?? habitPending[0] ?? mainPending[0] ?? null;
  }, [habitPending, mainPending, sidePending]);

  if (!bootstrap) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerFallback}>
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
  const narrative =
    briefing?.narrative || 'Prioritize your Main Quest first. Complete one deep block cleanly.';

  const focusHasStarted = focusState
    ? focusState.isRunning || focusState.pausedRemainingSec < focusState.durationSec
    : false;

  const bossHpPct =
    boss && boss.max_hp > 0 ? Math.max(0, Math.min(100, Math.round((boss.current_hp / boss.max_hp) * 100))) : 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TelemetryHeader
        level={character.level}
        xp={character.xp}
        xpToNext={character.xpToNext}
        streak={streak.current}
        rank={character.rank}
      />

      {/* Pinned Lock-Screen-Safe Active Focus Bar */}
      {focusState ? (
        <View style={styles.focusBar}>
          <View style={styles.focusTopRow}>
            <View style={styles.focusTitleRow}>
              <View style={[styles.focusDot, focusState.isRunning && styles.focusDotActive]} />
              <Text style={styles.focusTitle} numberOfLines={1}>
                {focusState.title}
              </Text>
            </View>
            <Text style={styles.focusTimer}>{formatCountdown(displayRemainingSec)}</Text>
          </View>

          {!focusHasStarted ? (
            <View style={styles.presetRow}>
              {FOCUS_PRESETS_MIN.map((mins) => {
                const selected = focusState.durationSec === mins * 60;
                return (
                  <Pressable
                    key={mins}
                    style={[styles.presetChip, selected && styles.presetChipActive]}
                    onPress={() => void handleSelectFocusPreset(mins)}>
                    <Text style={[styles.presetChipText, selected && styles.presetChipTextActive]}>
                      {mins}m
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <View style={styles.focusControls}>
            {focusState.isRunning ? (
              <Pressable style={styles.focusBtnSecondary} onPress={() => void handlePauseFocus()}>
                <Pause size={14} color={HUD.textPrimary} />
                <Text style={styles.focusBtnSecText}>Pause</Text>
              </Pressable>
            ) : (
              <Pressable style={styles.focusBtnEmber} onPress={() => void handleStartOrResumeFocus()}>
                <Play size={14} color="#09090B" />
                <Text style={styles.focusBtnEmberText}>
                  {focusHasStarted ? 'Resume' : 'Start Focus'}
                </Text>
              </Pressable>
            )}

            <Pressable style={styles.focusBtnGreen} onPress={() => void handleFinishFocusEarly()}>
              <Check size={14} color="#09090B" />
              <Text style={styles.focusBtnEmberText}>Finish & Claim XP</Text>
            </Pressable>

            <Pressable style={styles.focusBtnCancel} onPress={() => void handleCancelFocus()} hitSlop={6}>
              <X size={16} color={HUD.textMuted} />
            </Pressable>
          </View>
        </View>
      ) : null}

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={HUD.ember} />
          }>
          {/* Toast feedback */}
          {toast ? (
            <View
              style={[
                styles.toastBar,
                toast.kind === 'ok'
                  ? styles.toastOk
                  : toast.kind === 'err'
                    ? styles.toastErr
                    : styles.toastInfo,
              ]}>
              <Text
                style={[
                  styles.toastText,
                  toast.kind === 'ok'
                    ? styles.textGreen
                    : toast.kind === 'err'
                      ? styles.textRed
                      : styles.textSecondary,
                ]}>
                {toast.text}
              </Text>
            </View>
          ) : null}

          {/* Date + Campaign + Daily Progress Pill */}
          <View style={styles.summaryRow}>
            <View>
              <Text style={styles.todayHeading}>Today</Text>
              <Text style={styles.dateMeta}>
                {bootstrap.today} · {character.campaign.toUpperCase()}
              </Text>
            </View>
            <View style={styles.progressPill}>
              <Text style={styles.progressPillText}>
                {todayStats.completed} / {todayStats.total} Done · +{todayStats.xpToday} XP
              </Text>
            </View>
          </View>

          {/* Tactical Briefing + Listen + Sync GitHub */}
          <View style={styles.card}>
            <Text style={styles.briefingText}>{narrative}</Text>

            <View style={styles.actionChipRow}>
              <Pressable style={styles.chipBtn} onPress={() => void handleListenBriefing()}>
                {voiceLoading ? (
                  <ActivityIndicator size="small" color={HUD.ember} />
                ) : voicePlaying ? (
                  <Square size={13} color={HUD.ember} />
                ) : (
                  <Volume2 size={14} color={HUD.textPrimary} />
                )}
                <Text style={styles.chipBtnText}>
                  {voiceLoading ? 'Loading...' : voicePlaying ? 'Stop' : 'Listen'}
                </Text>
              </Pressable>

              {githubUsername ? (
                <Pressable style={styles.chipBtn} onPress={() => void handleSyncGithub()}>
                  {syncingGithub ? (
                    <ActivityIndicator size="small" color={HUD.ember} />
                  ) : (
                    <GitCommit size={14} color={HUD.textPrimary} />
                  )}
                  <Text style={styles.chipBtnText}>Sync GitHub</Text>
                </Pressable>
              ) : null}

              {githubStatus ? (
                <View
                  style={[
                    styles.ghStatusPill,
                    githubStatus.verified ? styles.ghPillVerified : styles.ghPillEmpty,
                  ]}>
                  <Text
                    style={[
                      styles.ghStatusText,
                      githubStatus.verified ? styles.textGreen : styles.textSecondary,
                    ]}>
                    {githubStatus.text}
                  </Text>
                </View>
              ) : null}
            </View>

            {!githubUsername && hasCodePendingQuest ? (
              <Pressable onPress={() => router.push('/(tabs)/settings')}>
                <Text style={styles.connectGithubLink}>
                  Connect GitHub in Settings for auto-verified coding XP →
                </Text>
              </Pressable>
            ) : null}
          </View>

          {/* Zero-Punishment Recovery Banner */}
          {showRecoveryBanner && shortestRecoveryQuest ? (
            <View style={styles.recoveryBanner}>
              <View style={styles.recoveryHeader}>
                <Flame size={15} color={HUD.ember} />
                <Text style={styles.recoveryTitle}>Momentum Reset</Text>
              </View>
              <Text style={styles.recoveryCopy}>
                Yesterday slipped. Finish 1 quest today to restart your streak—start with a
                15-minute focus block.
              </Text>
              <Pressable
                style={styles.recoveryBtn}
                onPress={() => void openFocusBar(shortestRecoveryQuest, 15, true)}>
                <Play size={13} color="#09090B" />
                <Text style={styles.recoveryBtnText}>Start 15m Focus</Text>
              </Pressable>
            </View>
          ) : null}

          {/* Quest Sections */}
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

          {/* Inline Add Quest + 1-Tap AI Suggest */}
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
              style={[styles.iconAddBtn, creatingQuest && styles.btnDisabled]}
              onPress={() => void handleCreateQuest()}
              disabled={creatingQuest}>
              {creatingQuest ? (
                <ActivityIndicator size="small" color="#09090B" />
              ) : (
                <Plus size={18} color="#09090B" />
              )}
            </Pressable>
            <Pressable
              style={[styles.aiBtn, suggestingQuests && styles.btnDisabled]}
              onPress={() => void handleSuggestQuests()}
              disabled={suggestingQuests}>
              {suggestingQuests ? (
                <ActivityIndicator size="small" color={HUD.ember} />
              ) : (
                <Sparkles size={16} color={HUD.ember} />
              )}
            </Pressable>
          </View>

          {/* Collapsible Completed Section */}
          {completedQuests.length > 0 ? (
            <View style={styles.completedBox}>
              <Pressable
                style={styles.completedToggle}
                onPress={() => setShowCompleted((v) => !v)}>
                {showCompleted ? (
                  <ChevronDown size={15} color={HUD.textSecondary} />
                ) : (
                  <ChevronRight size={15} color={HUD.textSecondary} />
                )}
                <Text style={styles.completedToggleText}>
                  Completed ({completedQuests.length})
                </Text>
              </Pressable>

              {showCompleted ? (
                <View style={styles.completedList}>
                  {completedQuests.map((q) => {
                    const focusMins = verifiedFocus[q.id];
                    return (
                      <View key={q.id} style={styles.completedRow}>
                        <View style={styles.completedCheck}>
                          <Check size={12} color="#09090B" />
                        </View>
                        <View style={styles.completedTextCol}>
                          <Text style={styles.completedTitle}>{q.title}</Text>
                          <View style={styles.completedBadges}>
                            <Text style={styles.completedXp}>+{q.xp_reward} XP</Text>
                            {focusMins ? (
                              <View style={styles.verifiedPill}>
                                <Text style={styles.verifiedPillText}>
                                  Verified Focus · {focusMins}m
                                </Text>
                              </View>
                            ) : null}
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Compact Weekly Boss HP Bar */}
          {boss ? (
            <View style={styles.bossCard}>
              <View style={styles.bossHeader}>
                <Text style={styles.bossLabel}>WEEKLY BOSS</Text>
                <Text style={styles.bossHpNums}>
                  {boss.current_hp} / {boss.max_hp} HP
                </Text>
              </View>
              <Text style={styles.bossName}>{boss.name}</Text>
              <View style={styles.bossTrack}>
                <View style={[styles.bossFill, { width: `${bossHpPct}%` }]} />
              </View>
              <Text style={styles.bossSub}>Complete quests to deal damage</Text>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

interface QuestGroupProps {
  label: string;
  quests: QuestRow[];
  highlightEmber?: boolean;
  allowFocus: boolean;
  activeFocusQuestId: string | null;
  onComplete: (quest: QuestRow) => void;
  onFocus: (quest: QuestRow) => void;
  onDelete: (id: string) => void;
}

function QuestGroup({
  label,
  quests,
  highlightEmber,
  allowFocus,
  activeFocusQuestId,
  onComplete,
  onFocus,
  onDelete,
}: QuestGroupProps) {
  if (quests.length === 0) return null;

  return (
    <View style={styles.groupBlock}>
      <Text style={styles.groupLabel}>{label}</Text>
      <View style={styles.groupList}>
        {quests.map((quest) => {
          const primaryTag = quest.tags[0]?.toUpperCase() || quest.quest_type.toUpperCase();
          const isFocusing = activeFocusQuestId === quest.id;
          const canDelete = quest.source === 'custom' || quest.source === 'ai';

          return (
            <View
              key={quest.id}
              style={[
                styles.questRow,
                highlightEmber && styles.questRowEmber,
                isFocusing && styles.questRowFocusing,
              ]}>
              <Pressable style={styles.questCheckbox} onPress={() => onComplete(quest)} hitSlop={6}>
                <View style={styles.checkboxInner} />
              </Pressable>

              <View style={styles.questBody}>
                <Text style={styles.questTitle}>{quest.title}</Text>
                <View style={styles.questMetaRow}>
                  <View style={styles.tagPill}>
                    <Text style={styles.tagText}>{primaryTag}</Text>
                  </View>
                  <Text style={styles.xpBadge}>+{quest.xp_reward} XP</Text>

                  {allowFocus ? (
                    <Pressable
                      style={[styles.focusChip, isFocusing && styles.focusChipActive]}
                      onPress={() => onFocus(quest)}>
                      <Play size={11} color={isFocusing ? '#09090B' : HUD.ember} />
                      <Text
                        style={[
                          styles.focusChipText,
                          isFocusing && styles.focusChipTextActive,
                        ]}>
                        {isFocusing ? 'Active' : 'Focus'}
                      </Text>
                    </Pressable>
                  ) : null}

                  {canDelete ? (
                    <Pressable
                      style={styles.deleteIconBtn}
                      onPress={() => onDelete(quest.id)}
                      hitSlop={6}>
                      <Trash2 size={13} color={HUD.textMuted} />
                    </Pressable>
                  ) : null}
                </View>
              </View>
            </View>
          );
        })}
      </View>
    </View>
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
  centerFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  errorText: {
    color: HUD.red,
    fontSize: 14,
    textAlign: 'center',
  },
  retryBtn: {
    backgroundColor: HUD.ember,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  retryText: {
    fontWeight: '700',
    color: '#09090B',
  },
  focusBar: {
    backgroundColor: HUD.elevated,
    borderBottomWidth: 1,
    borderBottomColor: HUD.emberBorder,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
  },
  focusTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  focusTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  focusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: HUD.textMuted,
  },
  focusDotActive: {
    backgroundColor: HUD.ember,
  },
  focusTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: HUD.textPrimary,
  },
  focusTimer: {
    fontFamily: MONO_FONT,
    fontSize: 18,
    fontWeight: '700',
    color: HUD.ember,
    fontVariant: ['tabular-nums'],
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetChip: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  presetChipActive: {
    borderColor: HUD.ember,
    backgroundColor: HUD.emberSoft,
  },
  presetChipText: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    color: HUD.textSecondary,
    fontWeight: '600',
  },
  presetChipTextActive: {
    color: HUD.ember,
  },
  focusControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  focusBtnEmber: {
    backgroundColor: HUD.ember,
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  focusBtnEmberText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#09090B',
  },
  focusBtnSecondary: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.borderHover,
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  focusBtnSecText: {
    fontSize: 12,
    fontWeight: '600',
    color: HUD.textPrimary,
  },
  focusBtnGreen: {
    backgroundColor: HUD.green,
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  focusBtnCancel: {
    marginLeft: 'auto',
    padding: 4,
  },
  scrollContent: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  toastBar: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  toastOk: {
    backgroundColor: HUD.greenSoft,
    borderColor: HUD.greenBorder,
  },
  toastErr: {
    backgroundColor: HUD.redSoft,
    borderColor: HUD.redBorder,
  },
  toastInfo: {
    backgroundColor: HUD.elevated,
    borderColor: HUD.border,
  },
  toastText: {
    fontSize: 12,
    fontWeight: '600',
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  todayHeading: {
    fontSize: 22,
    fontWeight: '700',
    color: HUD.textPrimary,
    letterSpacing: -0.4,
  },
  dateMeta: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    color: HUD.textMuted,
    marginTop: 2,
  },
  progressPill: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  progressPillText: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '600',
    color: HUD.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  card: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  briefingText: {
    fontSize: 14,
    lineHeight: 20,
    color: HUD.textPrimary,
  },
  actionChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  chipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.borderHover,
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: HUD.textPrimary,
  },
  ghStatusPill: {
    borderRadius: 7,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  ghPillVerified: {
    backgroundColor: HUD.greenSoft,
    borderColor: HUD.greenBorder,
  },
  ghPillEmpty: {
    backgroundColor: HUD.elevated,
    borderColor: HUD.border,
  },
  ghStatusText: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '600',
  },
  connectGithubLink: {
    fontSize: 12,
    color: HUD.ember,
    fontWeight: '500',
  },
  recoveryBanner: {
    backgroundColor: HUD.emberSoft,
    borderWidth: 1,
    borderColor: HUD.emberBorder,
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  recoveryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  recoveryTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: HUD.ember,
  },
  recoveryCopy: {
    fontSize: 13,
    lineHeight: 18,
    color: HUD.textPrimary,
  },
  recoveryBtn: {
    alignSelf: 'flex-start',
    backgroundColor: HUD.ember,
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  recoveryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#09090B',
  },
  groupBlock: {
    gap: 8,
  },
  groupLabel: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: HUD.textMuted,
  },
  groupList: {
    gap: 8,
  },
  questRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 10,
    padding: 12,
  },
  questRowEmber: {
    borderLeftWidth: 3,
    borderLeftColor: HUD.ember,
  },
  questRowFocusing: {
    borderColor: HUD.emberBorder,
    backgroundColor: HUD.elevated,
  },
  questCheckbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: HUD.borderHover,
    backgroundColor: HUD.elevated,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxInner: {
    width: 8,
    height: 8,
  },
  questBody: {
    flex: 1,
    gap: 8,
  },
  questTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '500',
    color: HUD.textPrimary,
  },
  questMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  tagPill: {
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  tagText: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '600',
    color: HUD.textSecondary,
  },
  xpBadge: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    color: HUD.ember,
    fontVariant: ['tabular-nums'],
  },
  focusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: HUD.emberSoft,
    borderWidth: 1,
    borderColor: HUD.emberBorder,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginLeft: 'auto',
  },
  focusChipActive: {
    backgroundColor: HUD.ember,
    borderColor: HUD.ember,
  },
  focusChipText: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    color: HUD.ember,
  },
  focusChipTextActive: {
    color: '#09090B',
  },
  deleteIconBtn: {
    padding: 3,
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addInput: {
    flex: 1,
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: HUD.textPrimary,
  },
  iconAddBtn: {
    width: 40,
    height: 40,
    borderRadius: 9,
    backgroundColor: HUD.ember,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiBtn: {
    width: 40,
    height: 40,
    borderRadius: 9,
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  completedBox: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 10,
    padding: 12,
    gap: 10,
  },
  completedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  completedToggleText: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '600',
    color: HUD.textSecondary,
  },
  completedList: {
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: HUD.border,
    paddingTop: 10,
  },
  completedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  completedCheck: {
    width: 18,
    height: 18,
    borderRadius: 5,
    backgroundColor: HUD.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  completedTextCol: {
    flex: 1,
    gap: 4,
  },
  completedTitle: {
    fontSize: 14,
    color: HUD.textMuted,
    textDecorationLine: 'line-through',
  },
  completedBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  completedXp: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    color: HUD.textMuted,
  },
  verifiedPill: {
    backgroundColor: HUD.greenSoft,
    borderWidth: 1,
    borderColor: HUD.greenBorder,
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  verifiedPillText: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    color: HUD.green,
  },
  bossCard: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  bossHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bossLabel: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: HUD.red,
  },
  bossHpNums: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    color: HUD.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  bossName: {
    fontSize: 15,
    fontWeight: '600',
    color: HUD.textPrimary,
  },
  bossTrack: {
    height: 6,
    backgroundColor: HUD.elevated,
    borderRadius: 3,
    overflow: 'hidden',
  },
  bossFill: {
    height: '100%',
    backgroundColor: HUD.red,
    borderRadius: 3,
  },
  bossSub: {
    fontSize: 12,
    color: HUD.textMuted,
  },
  textGreen: { color: HUD.green },
  textRed: { color: HUD.red },
  textSecondary: { color: HUD.textSecondary },
});
