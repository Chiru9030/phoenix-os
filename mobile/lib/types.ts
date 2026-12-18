export type QuestType = 'main' | 'side' | 'daily_challenge' | 'boss_fight';
export type QuestStatus = 'pending' | 'completed' | 'expired';
export type CampaignSlug = 'placement' | 'startup' | 'fitness' | 'exam' | 'upsc' | 'general';
export type VoicePresetId = 'christopher' | 'andrew' | 'aria' | 'ryan';
export type PillarKey = 'build' | 'mind' | 'body' | 'discipline';

export type StatName =
  | 'strength'
  | 'intelligence'
  | 'discipline'
  | 'creativity'
  | 'finance'
  | 'charisma'
  | 'wisdom'
  | 'health'
  | 'coding_skill'
  | 'communication';

export interface QuestRow {
  id: string;
  quest_type: QuestType;
  title: string;
  description: string | null;
  tags: string[];
  xp_reward: number;
  gold_reward: number;
  stat_rewards: Partial<Record<StatName, number>>;
  status: QuestStatus;
  source?: string | null;
  double_xp?: boolean;
  habit_id?: string | null;
  goal_id?: string | null;
}

export interface BriefingRow {
  id: string;
  briefing_date: string;
  narrative: string;
  generated_by: string | null;
}

export interface BossRow {
  id: string;
  name: string;
  description: string | null;
  difficulty: string;
  max_hp: number;
  current_hp: number;
  xp_reward: number;
  gold_reward: number;
  expires_at: string;
}

export interface PillarSummary {
  key: PillarKey;
  label: string;
  subtitle: string;
  score: number;
  total: number;
}

export interface BootstrapResponse {
  player: {
    name: string;
    characterClass: string;
    level: number;
    currentXp: number;
    xpToNext: number;
    gold: number;
    lifetimeXp: number;
    skillPoints: number;
    stats: Record<StatName, number>;
    avatarSeed: string;
    streak: {
      current: number;
      longest: number;
      freezeTokens: number;
      state: string;
      multiplier: number;
    };
    campaign: string;
    soundEnabled: boolean;
  };
  today: string;
  quests: QuestRow[];
  briefing: BriefingRow | null;
  event: {
    id: string;
    event_date: string;
    event_type: string;
    description: string;
    effect: Record<string, unknown>;
    resolved: boolean;
  } | null;
  boss: BossRow | null;
  hiddenBoss: BossRow | null;
  verifiedFocus: Record<string, number>;
  character: {
    id: string;
    name: string;
    characterClass: string;
    level: number;
    xp: number;
    xpToNext: number;
    lifetimeXp: number;
    gold: number;
    rank: number;
    campaign: string;
  };
  streak: {
    current: number;
    state: string;
    longest: number;
    freezeTokens: number;
  };
  pillars: PillarSummary[];
  rawStats?: Record<StatName, number>;
  todayStats: {
    completed: number;
    total: number;
    xpToday: number;
  };
  githubUsername: string;
  voicePreset: VoicePresetId;
}

export interface CompletionResult {
  quest: { id: string; title: string; type: string };
  xp: { base: number; final: number; multiplier: number; bonusPct: number };
  gold: number;
  stats: Partial<Record<StatName, number>>;
  bonuses: Array<{ label: string; pct: number }>;
  dayCleared: boolean;
  progress: {
    level: number;
    currentXp: number;
    xpToNext: number;
    gold: number;
    leveledUp: boolean;
  };
  bosses: {
    damaged: Array<{ name: string; damage: number; defeated: boolean }>;
  };
  awards: Array<{ type: string; key: string; title: string; detail?: string }>;
  verifiedFocus?: boolean;
  focusMinutes?: number | null;
  warnings: string[];
}

export interface GoalRow {
  id: string;
  title: string;
  notes: string | null;
  quest_type: 'main' | 'side' | 'boss_fight';
  status: 'active' | 'done' | 'dropped';
  due_date: string | null;
  created_at: string;
}

export interface HabitRow {
  id: string;
  title: string;
  quest_type: 'main' | 'side' | 'daily_challenge';
  days_of_week: number[];
  active: boolean;
  created_at: string;
}

export interface CampaignInfo {
  slug: string;
  name: string;
  description: string | null;
}

export interface AiTelemetry {
  configuredProvider: string;
  activeMode: 'live' | 'fallback' | 'offline';
  model: string | null;
  lastErrorMessage: string | null;
  lastCheckedAt: string | null;
}

export interface SettingsResponse {
  characterName: string;
  username: string;
  timezone: string;
  difficulty: 'gentle' | 'normal' | 'hardcore';
  focusStats: string[];
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  voicePreset: VoicePresetId;
  githubUsername: string;
  dm: {
    provider: string;
    configured: boolean;
  };
  aiTelemetry: AiTelemetry;
}

export interface AiPingResult {
  ok: boolean;
  configuredProvider: string;
  activeMode: 'live' | 'fallback' | 'offline';
  model: string | null;
  lastErrorMessage: string | null;
  lastCheckedAt: string | null;
  latencyMs: number;
  telemetry: AiTelemetry;
}

export const VOICE_PRESETS: Array<{ id: VoicePresetId; label: string; detail: string }> = [
  { id: 'christopher', label: 'Christopher', detail: 'Calm tactical command' },
  { id: 'andrew', label: 'Andrew', detail: 'Warm steady strategist' },
  { id: 'aria', label: 'Aria', detail: 'Crisp studio clarity' },
  { id: 'ryan', label: 'Ryan', detail: 'Focused high energy' },
];

export const TRACK_OPTIONS: Array<{
  slug: CampaignSlug;
  label: string;
  subtitle: string;
  examples: string[];
}> = [
  {
    slug: 'placement',
    label: 'Placement & Coding',
    subtitle: 'DSA, system design & interview prep',
    examples: [
      'Solve 15 DSA problems & ship portfolio update',
      'Complete 3 system design drills and push daily GitHub commits',
      'Finish 2 mock coding rounds & review mistakes',
    ],
  },
  {
    slug: 'startup',
    label: 'Ship a Project / Startup',
    subtitle: 'Product engineering, launches & user feedback',
    examples: [
      'Ship MVP onboarding flow and run 5 user interviews',
      'Close 4 critical product bugs and publish release notes',
      'Build billing integration & deploy production build',
    ],
  },
  {
    slug: 'fitness',
    label: 'Strength & Fitness',
    subtitle: 'Progressive training, conditioning & recovery',
    examples: [
      'Hit 4 strength sessions & walk 10,000 steps daily',
      'Complete 3 hypertrophy lifts + 2 zone-2 cardio blocks',
      'Track protein daily and sleep 7.5h for 7 straight nights',
    ],
  },
  {
    slug: 'exam',
    label: 'Exam Sprint',
    subtitle: 'Deep revision blocks, timed mocks & recall',
    examples: [
      'Finish 2 full timed practice papers & error log',
      'Revise 6 core chapters using active recall sheets',
      'Clear 120 practice questions before Friday',
    ],
  },
  {
    slug: 'general',
    label: 'Balanced Execution',
    subtitle: 'Build, health & daily discipline habits',
    examples: [
      'Ship 1 deep work block + 45m training every weekday',
      'Clear weekly inbox & complete 5 focused morning sprints',
      'Read 100 pages & hit 4 workouts this week',
    ],
  },
];

export const STAT_LABELS: Array<{ key: StatName; label: string }> = [
  { key: 'coding_skill', label: 'Coding' },
  { key: 'creativity', label: 'Creativity' },
  { key: 'finance', label: 'Finance' },
  { key: 'intelligence', label: 'Intelligence' },
  { key: 'wisdom', label: 'Wisdom' },
  { key: 'strength', label: 'Strength' },
  { key: 'health', label: 'Health' },
  { key: 'discipline', label: 'Discipline' },
  { key: 'communication', label: 'Communication' },
  { key: 'charisma', label: 'Charisma' },
];
