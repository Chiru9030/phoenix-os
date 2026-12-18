import React, { useState } from 'react';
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
import { Flame, ArrowRight, GitBranch, Globe } from 'lucide-react-native';
import { hasSupabaseConfig, signInWithOAuthProvider, supabase } from '../../lib/supabase';
import { HUD, MONO_FONT } from '../../lib/theme';

export default function LoginScreen() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [oauthProvider, setOauthProvider] = useState<'google' | 'github' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleOAuth(provider: 'google' | 'github') {
    setError(null);
    setNotice(null);
    setOauthProvider(provider);
    try {
      await signInWithOAuthProvider(provider);
    } catch (err) {
      setError(err instanceof Error ? err.message : `${provider} sign-in failed.`);
    } finally {
      setOauthProvider(null);
    }
  }

  async function handleSubmit() {
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (!hasSupabaseConfig) {
      setError('Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY in mobile/.env.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signin') {
        const { error: authErr } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (authErr) throw authErr;
      } else {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
        });
        if (signUpErr) throw signUpErr;
        if (!data.session) {
          setNotice('Account created. Sign in with your email and password.');
          setMode('signin');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled">
          <View style={styles.brandRow}>
            <View style={styles.brandIcon}>
              <Flame size={18} color={HUD.ember} />
            </View>
            <Text style={styles.brandTitle}>PHOENIX OS</Text>
          </View>

          <Text style={styles.headline}>
            Stop checking hollow boxes.{'\n'}Prove the work.
          </Text>
          <Text style={styles.subhead}>
            Daily execution HUD with lock-screen focus timers and live GitHub commit verification.
          </Text>

          <View style={styles.card}>
            <View style={styles.oauthStack}>
              <Pressable
                style={({ pressed }) => [
                  styles.oauthBtn,
                  (loading || oauthProvider !== null) && styles.btnDisabled,
                  pressed && oauthProvider === null && !loading && styles.btnPressed,
                ]}
                disabled={loading || oauthProvider !== null}
                onPress={() => void handleOAuth('google')}>
                {oauthProvider === 'google' ? (
                  <ActivityIndicator color={HUD.textPrimary} size="small" />
                ) : (
                  <>
                    <Globe size={16} color={HUD.textPrimary} />
                    <Text style={styles.oauthBtnText}>Continue with Google</Text>
                  </>
                )}
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.oauthBtn,
                  (loading || oauthProvider !== null) && styles.btnDisabled,
                  pressed && oauthProvider === null && !loading && styles.btnPressed,
                ]}
                disabled={loading || oauthProvider !== null}
                onPress={() => void handleOAuth('github')}>
                {oauthProvider === 'github' ? (
                  <ActivityIndicator color={HUD.textPrimary} size="small" />
                ) : (
                  <>
                    <GitBranch size={16} color={HUD.textPrimary} />
                    <Text style={styles.oauthBtnText}>Continue with GitHub</Text>
                  </>
                )}
              </Pressable>
            </View>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>OR EMAIL</Text>
              <View style={styles.dividerLine} />
            </View>

            <View style={styles.modeSwitch}>
              <Pressable
                style={[styles.modeBtn, mode === 'signin' && styles.modeBtnActive]}
                onPress={() => {
                  setMode('signin');
                  setError(null);
                  setNotice(null);
                }}>
                <Text style={[styles.modeBtnText, mode === 'signin' && styles.modeBtnTextActive]}>
                  Sign In
                </Text>
              </Pressable>
              <Pressable
                style={[styles.modeBtn, mode === 'signup' && styles.modeBtnActive]}
                onPress={() => {
                  setMode('signup');
                  setError(null);
                  setNotice(null);
                }}>
                <Text style={[styles.modeBtnText, mode === 'signup' && styles.modeBtnTextActive]}>
                  Create Account
                </Text>
              </Pressable>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>EMAIL</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="you@domain.com"
                placeholderTextColor={HUD.textMuted}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
                textContentType="emailAddress"
                style={styles.input}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>PASSWORD</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Min 6 characters"
                placeholderTextColor={HUD.textMuted}
                secureTextEntry
                autoComplete={mode === 'signin' ? 'password' : 'new-password'}
                textContentType="password"
                onSubmitEditing={handleSubmit}
                style={styles.input}
              />
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {notice ? (
              <View style={styles.noticeBox}>
                <Text style={styles.noticeText}>{notice}</Text>
              </View>
            ) : null}

            <Pressable
              style={({ pressed }) => [
                styles.submitBtn,
                (loading || oauthProvider !== null) && styles.btnDisabled,
                pressed && !loading && oauthProvider === null && styles.btnPressed,
              ]}
              disabled={loading || oauthProvider !== null}
              onPress={handleSubmit}>
              {loading ? (
                <ActivityIndicator color="#09090B" size="small" />
              ) : (
                <>
                  <Text style={styles.submitText}>
                    {mode === 'signin' ? 'Enter Execution HUD' : 'Start in 30 Seconds'}
                  </Text>
                  <ArrowRight size={16} color="#09090B" />
                </>
              )}
            </Pressable>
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
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    gap: 16,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: HUD.emberSoft,
    borderWidth: 1,
    borderColor: HUD.emberBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontFamily: MONO_FONT,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: HUD.textPrimary,
  },
  headline: {
    fontSize: 28,
    fontWeight: '700',
    color: HUD.textPrimary,
    letterSpacing: -0.6,
    lineHeight: 34,
  },
  subhead: {
    fontSize: 14,
    lineHeight: 20,
    color: HUD.textSecondary,
    marginBottom: 4,
  },
  card: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 12,
    padding: 18,
    gap: 14,
  },
  oauthStack: {
    gap: 10,
  },
  oauthBtn: {
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.borderHover,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  oauthBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: HUD.textPrimary,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: HUD.border,
  },
  dividerText: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.8,
    color: HUD.textMuted,
  },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: HUD.elevated,
    borderRadius: 8,
    padding: 3,
    borderWidth: 1,
    borderColor: HUD.border,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 6,
  },
  modeBtnActive: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.borderHover,
  },
  modeBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: HUD.textMuted,
  },
  modeBtnTextActive: {
    color: HUD.textPrimary,
  },
  fieldGroup: {
    gap: 6,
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
  noticeBox: {
    backgroundColor: HUD.greenSoft,
    borderWidth: 1,
    borderColor: HUD.greenBorder,
    borderRadius: 8,
    padding: 10,
  },
  noticeText: {
    fontSize: 13,
    color: HUD.green,
  },
  submitBtn: {
    backgroundColor: HUD.ember,
    borderRadius: 8,
    paddingVertical: 13,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 2,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  btnPressed: {
    opacity: 0.88,
  },
  submitText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#09090B',
  },
});
