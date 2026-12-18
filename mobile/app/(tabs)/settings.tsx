import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Bell, Cpu, GitCommit, LogOut, Volume2 } from 'lucide-react-native';
import { TelemetryHeader } from '../../components/TelemetryHeader';
import { api } from '../../lib/api';
import { triggerImpact } from '../../lib/haptics';
import {
  configureMorningReminder,
  formatReminderTime,
  loadMorningReminderPrefs,
} from '../../lib/notifications';
import { useAppSession } from '../../lib/session-context';
import { HUD, MONO_FONT } from '../../lib/theme';
import { AiPingResult, AiTelemetry, VOICE_PRESETS, VoicePresetId } from '../../lib/types';

const REMINDER_TIMES = [
  { hour: 7, minute: 0, label: '7:00 AM' },
  { hour: 8, minute: 0, label: '8:00 AM' },
  { hour: 9, minute: 0, label: '9:00 AM' },
  { hour: 10, minute: 0, label: '10:00 AM' },
];

export default function SettingsScreen() {
  const { bootstrap, refreshBootstrap, signOut } = useAppSession();

  const [githubUsername, setGithubUsername] = useState(bootstrap?.githubUsername ?? '');
  const [voicePreset, setVoicePreset] = useState<VoicePresetId>(
    bootstrap?.voicePreset ?? 'christopher',
  );
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderHour, setReminderHour] = useState(8);
  const [reminderMinute, setReminderMinute] = useState(0);
  const [reminderNote, setReminderNote] = useState<string | null>(null);

  const [telemetry, setTelemetry] = useState<AiTelemetry | null>(null);
  const [telemetryLoading, setTelemetryLoading] = useState(true);
  const [pingResult, setPingResult] = useState<AiPingResult | null>(null);
  const [testingAi, setTestingAi] = useState(false);

  useEffect(() => {
    void loadMorningReminderPrefs().then((prefs) => {
      setReminderEnabled(prefs.enabled);
      setReminderHour(prefs.hour);
      setReminderMinute(prefs.minute);
    });

    void api
      .getSettings()
      .then((res) => {
        setGithubUsername(res.githubUsername ?? bootstrap?.githubUsername ?? '');
        setVoicePreset(res.voicePreset ?? bootstrap?.voicePreset ?? 'christopher');
        if (res.aiTelemetry) setTelemetry(res.aiTelemetry);
      })
      .catch(() => {})
      .finally(() => setTelemetryLoading(false));
  }, [bootstrap?.githubUsername, bootstrap?.voicePreset]);

  async function handleSaveIntegration(nextVoice?: VoicePresetId) {
    const selectedVoice = nextVoice ?? voicePreset;
    setSaving(true);
    setSaveMessage(null);
    try {
      await triggerImpact('light');
      await api.saveSettings({
        githubUsername: githubUsername.trim().replace(/^@/, ''),
        voicePreset: selectedVoice,
      });
      await refreshBootstrap();
      setSaveMessage('Saved');
    } catch (err) {
      setSaveMessage(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleReminder(nextEnabled: boolean, hour = reminderHour, minute = reminderMinute) {
    setReminderNote(null);
    try {
      await triggerImpact('light');
      const { prefs, permissionDenied } = await configureMorningReminder(nextEnabled, hour, minute);
      setReminderEnabled(prefs.enabled);
      setReminderHour(prefs.hour);
      setReminderMinute(prefs.minute);
      if (permissionDenied) {
        setReminderNote('Enable notification permissions in device Settings to schedule check-ins.');
      } else if (prefs.enabled) {
        setReminderNote(`Scheduled daily at ${formatReminderTime(prefs.hour, prefs.minute)}`);
      } else {
        setReminderNote('Daily morning check-in paused.');
      }
    } catch (err) {
      setReminderNote(err instanceof Error ? err.message : 'Unable to schedule notification.');
    }
  }

  async function handleTestAi() {
    if (testingAi) return;
    setTestingAi(true);
    try {
      const res = await api.testAi();
      setPingResult(res);
      setTelemetry(res.telemetry);
    } catch (err) {
      setTelemetry({
        configuredProvider: 'unknown',
        activeMode: 'offline',
        model: null,
        lastErrorMessage: err instanceof Error ? err.message : 'Connection failed',
        lastCheckedAt: new Date().toISOString(),
      });
    } finally {
      setTestingAi(false);
    }
  }

  const activeMode: 'live' | 'fallback' | 'offline' | 'checking' | 'unknown' =
    telemetry?.activeMode ?? (telemetryLoading ? 'checking' : 'unknown');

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
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Text style={styles.pageTitle}>Settings</Text>

        {/* GitHub Proof-of-Work */}
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <GitCommit size={16} color={HUD.textPrimary} />
            <Text style={styles.cardTitle}>GitHub Proof-of-Work</Text>
          </View>
          <Text style={styles.helperText}>
            Connect your GitHub handle to auto-verify public daily commits on Today.
          </Text>
          <View style={styles.rowGap}>
            <TextInput
              value={githubUsername}
              onChangeText={setGithubUsername}
              placeholder="github-handle"
              placeholderTextColor={HUD.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />
            <Pressable
              style={[styles.saveBtn, saving && styles.btnDisabled]}
              onPress={() => handleSaveIntegration()}
              disabled={saving}>
              {saving ? (
                <ActivityIndicator size="small" color="#09090B" />
              ) : (
                <Text style={styles.saveBtnText}>Save</Text>
              )}
            </Pressable>
          </View>
          {saveMessage ? <Text style={styles.savedText}>{saveMessage}</Text> : null}
        </View>

        {/* Voice Preset */}
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <Volume2 size={16} color={HUD.textPrimary} />
            <Text style={styles.cardTitle}>Briefing Narrator</Text>
          </View>
          <View style={styles.presetList}>
            {VOICE_PRESETS.map((preset) => {
              const selected = voicePreset === preset.id;
              return (
                <Pressable
                  key={preset.id}
                  style={[styles.presetRow, selected && styles.presetRowActive]}
                  onPress={() => {
                    setVoicePreset(preset.id);
                    void handleSaveIntegration(preset.id);
                  }}>
                  <View>
                    <Text style={styles.presetName}>{preset.label}</Text>
                    <Text style={styles.presetDetail}>{preset.detail}</Text>
                  </View>
                  {selected ? <Text style={styles.activeTag}>SELECTED</Text> : null}
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Daily Morning Notification */}
        <View style={styles.card}>
          <View style={styles.toggleHeader}>
            <View style={styles.cardTitleRow}>
              <Bell size={16} color={HUD.textPrimary} />
              <Text style={styles.cardTitle}>Morning Check-in Alert</Text>
            </View>
            <Switch
              value={reminderEnabled}
              onValueChange={(val) => void handleToggleReminder(val)}
              trackColor={{ false: HUD.elevated, true: HUD.ember }}
              thumbColor="#FAFAFA"
            />
          </View>
          <Text style={styles.helperText}>
            Daily local reminder: &ldquo;Your Phoenix OS board is ready. Lock in today&apos;s Main Quest.&rdquo;
          </Text>
          <View style={styles.timeRow}>
            {REMINDER_TIMES.map((slot) => {
              const active = reminderHour === slot.hour && reminderMinute === slot.minute;
              return (
                <Pressable
                  key={slot.label}
                  style={[styles.timeChip, active && styles.timeChipActive]}
                  onPress={() => void handleToggleReminder(true, slot.hour, slot.minute)}>
                  <Text style={[styles.timeChipText, active && styles.timeChipTextActive]}>
                    {slot.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {reminderNote ? <Text style={styles.noteText}>{reminderNote}</Text> : null}
        </View>

        {/* AI Tactician Diagnostics */}
        <View style={styles.card}>
          <View style={styles.toggleHeader}>
            <View style={styles.cardTitleRow}>
              <Cpu size={16} color={HUD.textPrimary} />
              <Text style={styles.cardTitle}>AI Tactician Status</Text>
            </View>
            <View
              style={[
                styles.statusBadge,
                activeMode === 'live'
                  ? styles.badgeGreen
                  : activeMode === 'fallback'
                    ? styles.badgeRed
                    : styles.badgeNeutral,
              ]}>
              <Text
                style={[
                  styles.statusBadgeText,
                  activeMode === 'live'
                    ? styles.textGreen
                    : activeMode === 'fallback'
                      ? styles.textRed
                      : styles.textNeutral,
                ]}>
                {activeMode === 'live'
                  ? 'LIVE LLM'
                  : activeMode === 'fallback'
                    ? 'DEGRADED'
                    : activeMode === 'checking'
                      ? 'CHECKING...'
                      : activeMode === 'unknown'
                        ? 'UNKNOWN'
                        : 'OFFLINE'}
              </Text>
            </View>
          </View>

          {pingResult ? (
            <Text style={styles.pingInfo}>
              Provider: {pingResult.configuredProvider} · Model: {pingResult.model ?? 'default'} ·{' '}
              {pingResult.latencyMs}ms
            </Text>
          ) : telemetry ? (
            <Text style={styles.pingInfo}>
              Provider: {telemetry.configuredProvider} · Model: {telemetry.model ?? 'configured'}
            </Text>
          ) : null}

          {telemetry?.lastErrorMessage ? (
            <Text style={styles.errorText}>{telemetry.lastErrorMessage}</Text>
          ) : null}

          <Pressable
            style={[styles.outlineBtn, testingAi && styles.btnDisabled]}
            onPress={handleTestAi}
            disabled={testingAi}>
            {testingAi ? (
              <ActivityIndicator size="small" color={HUD.ember} />
            ) : (
              <Text style={styles.outlineBtnText}>Test AI Connection</Text>
            )}
          </Pressable>
        </View>

        {/* Sign Out */}
        <Pressable style={styles.signOutBtn} onPress={() => void signOut()}>
          <LogOut size={16} color={HUD.red} />
          <Text style={styles.signOutText}>Sign Out</Text>
        </Pressable>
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
    paddingBottom: 32,
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: HUD.textPrimary,
    letterSpacing: -0.4,
  },
  card: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  toggleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: HUD.textPrimary,
  },
  helperText: {
    fontSize: 12,
    lineHeight: 17,
    color: HUD.textSecondary,
  },
  rowGap: {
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
    paddingVertical: 10,
    fontSize: 14,
    color: HUD.textPrimary,
  },
  saveBtn: {
    backgroundColor: HUD.ember,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#09090B',
  },
  savedText: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    color: HUD.green,
  },
  presetList: {
    gap: 8,
  },
  presetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  presetRowActive: {
    borderColor: HUD.ember,
    backgroundColor: HUD.emberSoft,
  },
  presetName: {
    fontSize: 14,
    fontWeight: '600',
    color: HUD.textPrimary,
  },
  presetDetail: {
    fontSize: 12,
    color: HUD.textSecondary,
  },
  activeTag: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    color: HUD.ember,
  },
  timeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  timeChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.border,
  },
  timeChipActive: {
    backgroundColor: HUD.emberSoft,
    borderColor: HUD.ember,
  },
  timeChipText: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    color: HUD.textSecondary,
    fontWeight: '600',
  },
  timeChipTextActive: {
    color: HUD.ember,
  },
  noteText: {
    fontSize: 12,
    color: HUD.textSecondary,
  },
  statusBadge: {
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeGreen: {
    backgroundColor: HUD.greenSoft,
    borderColor: HUD.greenBorder,
  },
  badgeRed: {
    backgroundColor: HUD.redSoft,
    borderColor: HUD.redBorder,
  },
  badgeNeutral: {
    backgroundColor: HUD.elevated,
    borderColor: HUD.border,
  },
  statusBadgeText: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
  },
  textGreen: { color: HUD.green },
  textRed: { color: HUD.red },
  textNeutral: { color: HUD.textSecondary },
  pingInfo: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    color: HUD.textSecondary,
  },
  errorText: {
    fontSize: 12,
    color: HUD.red,
  },
  outlineBtn: {
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.borderHover,
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
  },
  outlineBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: HUD.textPrimary,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  signOutBtn: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.redBorder,
    borderRadius: 10,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  signOutText: {
    fontSize: 14,
    fontWeight: '600',
    color: HUD.red,
  },
});
