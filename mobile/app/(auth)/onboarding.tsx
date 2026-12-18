import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ArrowLeft, ArrowRight, Check, Rocket } from 'lucide-react-native';
import { api } from '../../lib/api';
import { useAppSession } from '../../lib/session-context';
import { HUD, MONO_FONT } from '../../lib/theme';
import { CampaignSlug, TRACK_OPTIONS } from '../../lib/types';

export default function OnboardingScreen() {
  const { session, refreshBootstrap, signOut } = useAppSession();

  const defaultName = useMemo(() => {
    const metaName =
      typeof session?.user?.user_metadata?.full_name === 'string'
        ? session.user.user_metadata.full_name
        : typeof session?.user?.user_metadata?.name === 'string'
          ? session.user.user_metadata.name
          : '';
    if (metaName.trim()) return metaName.trim().slice(0, 32);
    const emailPrefix = session?.user?.email?.split('@')[0] ?? '';
    return emailPrefix.slice(0, 24);
  }, [session?.user]);

  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState(defaultName);
  const [track, setTrack] = useState<CampaignSlug>('placement');
  const [githubUsername, setGithubUsername] = useState('');
  const [firstGoal, setFirstGoal] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedTrack = useMemo(
    () => TRACK_OPTIONS.find((item) => item.slug === track) ?? TRACK_OPTIONS[0],
    [track],
  );

  function goToStepTwo() {
    setError(null);
    if (name.trim().length < 2) {
      setError('Enter your name or handle (at least 2 characters).');
      return;
    }
    setStep(2);
  }

  async function handleLaunch() {
    setError(null);
    const cleanGoal = firstGoal.trim();
    if (cleanGoal.length < 3) {
      setError('Set your #1 target for this week (or tap one of the presets below).');
      return;
    }

    setSubmitting(true);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      await api.onboard({
        name: name.trim(),
        campaignSlug: track,
        difficulty: 'normal',
        timezone: tz,
        githubUsername: githubUsername.trim().replace(/^@/, '') || undefined,
        firstGoal: cleanGoal,
      });
      await refreshBootstrap();
      router.replace('/(tabs)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initialize your board.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled">
          <View style={styles.topRow}>
            <Text style={styles.stepPill}>STEP {step} / 2</Text>
            <Pressable onPress={() => void signOut()}>
              <Text style={styles.signOutLink}>Sign out</Text>
            </Pressable>
          </View>

          {step === 1 ? (
            <View style={styles.section}>
              <Text style={styles.title}>Pick your execution track</Text>
              <Text style={styles.subtitle}>
                Your daily quests and 4 core pillars adapt automatically.
              </Text>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>NAME / HANDLE</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="Alex"
                  placeholderTextColor={HUD.textMuted}
                  style={styles.input}
                  maxLength={32}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>PRIMARY TRACK</Text>
                <View style={styles.trackList}>
                  {TRACK_OPTIONS.map((option) => {
                    const active = option.slug === track;
                    return (
                      <Pressable
                        key={option.slug}
                        onPress={() => setTrack(option.slug)}
                        style={[styles.trackCard, active && styles.trackCardActive]}>
                        <View style={styles.trackTextWrap}>
                          <Text style={styles.trackTitle}>{option.label}</Text>
                          <Text style={styles.trackSubtitle}>{option.subtitle}</Text>
                        </View>
                        {active ? (
                          <View style={styles.checkBadge}>
                            <Check size={14} color="#09090B" />
                          </View>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>GITHUB USERNAME (OPTIONAL)</Text>
                <TextInput
                  value={githubUsername}
                  onChangeText={setGithubUsername}
                  placeholder="Skip or add for auto-verified coding XP"
                  placeholderTextColor={HUD.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                />
              </View>

              {error ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              <Pressable style={styles.primaryBtn} onPress={goToStepTwo}>
                <Text style={styles.primaryBtnText}>Next: Set Weekly Target</Text>
                <ArrowRight size={16} color="#09090B" />
              </Pressable>
            </View>
          ) : (
            <View style={styles.section}>
              <Text style={styles.title}>What is the #1 thing you need to finish this week?</Text>
              <Text style={styles.subtitle}>
                This becomes your primary Main Quest on Day 1.
              </Text>

              <TextInput
                value={firstGoal}
                onChangeText={setFirstGoal}
                placeholder={selectedTrack.examples[0]}
                placeholderTextColor={HUD.textMuted}
                multiline
                style={[styles.input, styles.goalInput]}
                maxLength={140}
              />

              <View style={styles.examplesGroup}>
                <Text style={styles.label}>QUICK PRESETS FOR {selectedTrack.label.toUpperCase()}</Text>
                {selectedTrack.examples.map((example) => (
                  <Pressable
                    key={example}
                    onPress={() => setFirstGoal(example)}
                    style={styles.exampleChip}>
                    <Text style={styles.exampleText}>{example}</Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.paceBox}>
                <Text style={styles.paceText}>
                  Default daily cadence: <Text style={styles.paceHighlight}>2–3 quests/day</Text>
                </Text>
              </View>

              {error ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              <View style={styles.actionRow}>
                <Pressable
                  style={styles.secondaryBtn}
                  onPress={() => {
                    setError(null);
                    setStep(1);
                  }}
                  disabled={submitting}>
                  <ArrowLeft size={16} color={HUD.textSecondary} />
                  <Text style={styles.secondaryBtnText}>Back</Text>
                </Pressable>

                <Pressable
                  style={[styles.primaryBtn, styles.launchBtn, submitting && styles.btnDisabled]}
                  onPress={handleLaunch}
                  disabled={submitting}>
                  {submitting ? (
                    <ActivityIndicator color="#09090B" size="small" />
                  ) : (
                    <>
                      <Rocket size={16} color="#09090B" />
                      <Text style={styles.primaryBtnText}>Launch Today&apos;s Board</Text>
                    </>
                  )}
                </Pressable>
              </View>
            </View>
          )}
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
    padding: 20,
    gap: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepPill: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    color: HUD.ember,
    backgroundColor: HUD.emberSoft,
    borderWidth: 1,
    borderColor: HUD.emberBorder,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    overflow: 'hidden',
  },
  signOutLink: {
    fontSize: 13,
    color: HUD.textMuted,
  },
  section: {
    gap: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: HUD.textPrimary,
    letterSpacing: -0.4,
    lineHeight: 30,
  },
  subtitle: {
    fontSize: 14,
    color: HUD.textSecondary,
    lineHeight: 20,
  },
  fieldGroup: {
    gap: 8,
  },
  label: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
    color: HUD.textSecondary,
  },
  input: {
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    color: HUD.textPrimary,
  },
  goalInput: {
    minHeight: 76,
    textAlignVertical: 'top',
  },
  trackList: {
    gap: 8,
  },
  trackCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  trackCardActive: {
    borderColor: HUD.ember,
    backgroundColor: HUD.elevated,
  },
  trackTextWrap: {
    flex: 1,
    gap: 2,
  },
  trackTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: HUD.textPrimary,
  },
  trackSubtitle: {
    fontSize: 12,
    color: HUD.textSecondary,
  },
  checkBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: HUD.ember,
    alignItems: 'center',
    justifyContent: 'center',
  },
  examplesGroup: {
    gap: 8,
  },
  exampleChip: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  exampleText: {
    fontSize: 13,
    color: HUD.textSecondary,
  },
  paceBox: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  paceText: {
    fontSize: 13,
    color: HUD.textSecondary,
  },
  paceHighlight: {
    fontFamily: MONO_FONT,
    color: HUD.textPrimary,
    fontWeight: '600',
  },
  errorBox: {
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
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  primaryBtn: {
    backgroundColor: HUD.ember,
    borderRadius: 8,
    paddingVertical: 13,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  launchBtn: {
    flex: 1,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#09090B',
  },
  secondaryBtn: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 8,
    paddingVertical: 13,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: HUD.textSecondary,
  },
});
