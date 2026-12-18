import 'react-native-url-polyfill/auto';
import * as SecureStore from 'expo-secure-store';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { createClient } from '@supabase/supabase-js';

WebBrowser.maybeCompleteAuthSession();

const CHUNK_SIZE = 1800;

const ChunkedSecureStoreAdapter = {
  async getItem(key: string): Promise<string | null> {
    const countStr = await SecureStore.getItemAsync(`${key}__chunks`);
    if (countStr) {
      const count = Number.parseInt(countStr, 10);
      if (!Number.isFinite(count) || count <= 0) return null;
      const parts: string[] = [];
      for (let i = 0; i < count; i += 1) {
        const part = await SecureStore.getItemAsync(`${key}__chunk_${i}`);
        if (part === null) return null;
        parts.push(part);
      }
      return parts.join('');
    }
    return SecureStore.getItemAsync(key);
  },

  async setItem(key: string, value: string): Promise<void> {
    if (value.length <= CHUNK_SIZE) {
      await SecureStore.setItemAsync(key, value);
      await SecureStore.deleteItemAsync(`${key}__chunks`).catch(() => {});
      return;
    }

    const totalChunks = Math.ceil(value.length / CHUNK_SIZE);
    for (let i = 0; i < totalChunks; i += 1) {
      const slice = value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
      await SecureStore.setItemAsync(`${key}__chunk_${i}`, slice);
    }
    await SecureStore.setItemAsync(`${key}__chunks`, String(totalChunks));
    await SecureStore.deleteItemAsync(key).catch(() => {});
  },

  async removeItem(key: string): Promise<void> {
    const countStr = await SecureStore.getItemAsync(`${key}__chunks`);
    if (countStr) {
      const count = Number.parseInt(countStr, 10);
      if (Number.isFinite(count) && count > 0) {
        for (let i = 0; i < count; i += 1) {
          await SecureStore.deleteItemAsync(`${key}__chunk_${i}`).catch(() => {});
        }
      }
      await SecureStore.deleteItemAsync(`${key}__chunks`).catch(() => {});
    }
    await SecureStore.deleteItemAsync(key).catch(() => {});
  },
};

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const hasSupabaseConfig = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key',
  {
    auth: {
      storage: ChunkedSecureStoreAdapter,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  },
);

function parseAuthParams(callbackUrl: string): Record<string, string> {
  const params: Record<string, string> = {};
  const qIndex = callbackUrl.indexOf('?');
  const hIndex = callbackUrl.indexOf('#');

  const queryPart =
    qIndex !== -1 ? callbackUrl.slice(qIndex + 1, hIndex !== -1 && hIndex > qIndex ? hIndex : undefined) : '';
  const hashPart = hIndex !== -1 ? callbackUrl.slice(hIndex + 1) : '';

  for (const segment of [queryPart, hashPart]) {
    if (!segment) continue;
    for (const pair of segment.split('&')) {
      const eq = pair.indexOf('=');
      if (eq === -1) continue;
      const key = decodeURIComponent(pair.slice(0, eq).replace(/\+/g, ' '));
      const val = decodeURIComponent(pair.slice(eq + 1).replace(/\+/g, ' '));
      params[key] = val;
    }
  }
  return params;
}

export async function signInWithOAuthProvider(provider: 'google' | 'github'): Promise<{
  cancelled: boolean;
}> {
  if (!hasSupabaseConfig) {
    throw new Error('Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY in mobile/.env.');
  }

  const redirectTo = AuthSession.makeRedirectUri({
    scheme: 'phoenixos',
    path: 'auth/callback',
  });

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo,
      skipBrowserRedirect: true,
    },
  });

  if (error) throw error;
  if (!data?.url) {
    throw new Error(`Unable to start ${provider} sign-in.`);
  }

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type === 'cancel' || result.type === 'dismiss') {
    return { cancelled: true };
  }
  if (result.type !== 'success' || !result.url) {
    throw new Error(`${provider} sign-in did not complete.`);
  }

  const params = parseAuthParams(result.url);
  if (params.error_description || params.error) {
    throw new Error(params.error_description || params.error);
  }

  if (params.code) {
    const { error: exchangeErr } = await supabase.auth.exchangeCodeForSession(params.code);
    if (exchangeErr) throw exchangeErr;
    return { cancelled: false };
  }

  if (params.access_token && params.refresh_token) {
    const { error: setSessionErr } = await supabase.auth.setSession({
      access_token: params.access_token,
      refresh_token: params.refresh_token,
    });
    if (setSessionErr) throw setSessionErr;
    return { cancelled: false };
  }

  throw new Error('No authentication token returned from OAuth callback.');
}
