import { supabase } from './supabase';
import type {
  AiPingResult,
  BootstrapResponse,
  CampaignInfo,
  CampaignSlug,
  CompletionResult,
  GoalRow,
  HabitRow,
  QuestType,
  SettingsResponse,
  VoicePresetId,
} from './types';

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || 'https://phoenix-os-steel.vercel.app'
).replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;
  payload: unknown;

  constructor(status: number, message: string, payload?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

async function getAccessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new ApiError(401, 'Not signed in');
  }
  return token;
}

const DEFAULT_TIMEOUT_MS = 15_000;
const AI_TIMEOUT_MS = 30_000;

async function request<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    timeoutMs?: number;
  } = {},
): Promise<T> {
  const token = await getAccessToken();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError(408, `Request timed out after ${Math.round(timeoutMs / 1000)}s. Check your connection and try again.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    const errMsg =
      (typeof json?.error === 'string' && json.error) ||
      (typeof json?.message === 'string' && json.message) ||
      `Request failed (${res.status})`;
    throw new ApiError(res.status, errMsg, json);
  }

  return (json ?? {}) as T;
}

export const api = {
  getBootstrap() {
    return request<BootstrapResponse>('/api/mobile/bootstrap');
  },

  completeQuest(
    questId: string,
    focusOpts?: { focusDurationSec?: number; focusReachedZero?: boolean },
  ) {
    return request<CompletionResult>('/api/quests/complete', {
      method: 'POST',
      body: {
        questId,
        ...(focusOpts?.focusDurationSec !== undefined
          ? { focusDurationSec: focusOpts.focusDurationSec }
          : {}),
        ...(focusOpts?.focusReachedZero !== undefined
          ? { focusReachedZero: focusOpts.focusReachedZero }
          : {}),
      },
    });
  },

  createQuest(payload: { title: string; type?: QuestType; tags?: string[] }) {
    return request<{ ok: boolean; quest: BootstrapResponse['quests'][number] }>('/api/quests', {
      method: 'POST',
      body: payload,
    });
  },

  deleteQuest(id: string) {
    return request<{ ok: boolean }>(`/api/quests?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  suggestQuests(prompt: string) {
    return request<{
      ok: boolean;
      source: string;
      quests: BootstrapResponse['quests'];
      message?: string;
    }>('/api/quests/ai-generate', {
      method: 'POST',
      body: { prompt },
      timeoutMs: AI_TIMEOUT_MS,
    });
  },

  syncGithub(username?: string) {
    return request<{ verified: boolean; count: number; xpAwarded: number; message: string }>(
      '/api/verify/github',
      {
        method: 'POST',
        body: username ? { username } : {},
      },
    );
  },

  fetchBriefingAudio(text: string, voice: VoicePresetId) {
    return request<{
      ok: boolean;
      source: 'gemini-tts' | 'browser';
      voice: VoicePresetId;
      model?: string;
      mimeType: string | null;
      audioBase64: string | null;
      latencyMs?: number;
      error?: string;
    }>('/api/voice', {
      method: 'POST',
      body: { text, voice },
      timeoutMs: AI_TIMEOUT_MS,
    });
  },

  onboard(payload: {
    name: string;
    campaignSlug: CampaignSlug;
    difficulty?: 'gentle' | 'normal' | 'hardcore';
    timezone?: string;
    githubUsername?: string;
    firstGoal?: string;
  }) {
    return request<{ ok: boolean; name: string }>('/api/onboarding', {
      method: 'POST',
      body: payload,
    });
  },

  getGoals() {
    return request<{
      goals: GoalRow[];
      campaigns: CampaignInfo[];
      activeCampaignSlug: string;
    }>('/api/goals');
  },

  createGoal(payload: {
    title: string;
    questType: 'main' | 'side' | 'boss_fight';
    notes?: string;
    dueDate?: string;
  }) {
    return request<{ goal: GoalRow; onBoard: boolean }>('/api/goals', {
      method: 'POST',
      body: payload,
    });
  },

  updateGoalStatus(id: string, status: 'active' | 'done' | 'dropped') {
    return request<{ goal: GoalRow }>('/api/goals', {
      method: 'PATCH',
      body: { id, status },
    });
  },

  deleteGoal(id: string) {
    return request<{ ok: boolean }>(`/api/goals?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getHabits() {
    return request<{ habits: HabitRow[] }>('/api/habits');
  },

  createHabit(payload: {
    title: string;
    questType: 'main' | 'side' | 'daily_challenge';
    daysOfWeek: number[];
  }) {
    return request<{ habit: HabitRow; onBoard: boolean }>('/api/habits', {
      method: 'POST',
      body: payload,
    });
  },

  toggleHabit(id: string, active: boolean) {
    return request<{ habit: HabitRow }>('/api/habits', {
      method: 'PATCH',
      body: { id, active },
    });
  },

  deleteHabit(id: string) {
    return request<{ ok: boolean }>(`/api/habits?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  switchCampaign(slug: CampaignSlug) {
    return request<{ campaign: CampaignInfo }>('/api/campaign', {
      method: 'POST',
      body: { slug },
    });
  },

  getSettings() {
    return request<SettingsResponse>('/api/settings');
  },

  saveSettings(payload: {
    characterName?: string;
    githubUsername?: string;
    voicePreset?: VoicePresetId;
    soundEnabled?: boolean;
    hapticsEnabled?: boolean;
    difficulty?: 'gentle' | 'normal' | 'hardcore';
    timezone?: string;
  }) {
    return request<{ ok?: boolean } & Partial<SettingsResponse>>('/api/settings', {
      method: 'POST',
      body: payload,
    });
  },

  testAi() {
    return request<AiPingResult>('/api/settings/test-ai', {
      method: 'POST',
      body: {},
    });
  },
};
