import type { BossContext, BriefingContext, CoachContext, CoachTurn, DMResult, Difficulty, DungeonMaster, QuestContext, QuestDraft, QuestType, StatName, WeeklyReportContext } from '@/lib/types';
import { LlmDungeonMaster, anthropicTransport, openaiTransport, type LlmTransport } from './llm';
import { OfflineDungeonMaster } from './offline';
import { CRISIS_REPLY, looksLikeCrisis } from './sanitize';

export type AiActiveMode = 'live' | 'fallback' | 'offline';

export interface AiTelemetry {
  configuredProvider: string;
  activeMode: AiActiveMode;
  lastErrorMessage: string | null;
  lastCheckedAt: string | null;
}

export interface AiPingResult {
  ok: boolean;
  configuredProvider: string;
  activeMode: AiActiveMode;
  model: string | null;
  lastErrorMessage: string | null;
  lastCheckedAt: string | null;
  latencyMs: number;
  telemetry: AiTelemetry;
}

export function sanitizeTelemetryError(e: unknown): string {
  const rawMsg = (e instanceof Error ? e.message : String(e)).slice(0, 160);
  return rawMsg.replace(/(sk-[a-zA-Z0-9_-]+|AIza[0-9A-Za-z_-]+|AQ\.[0-9A-Za-z_.-]+)/g, '[REDACTED]');
}

/**
 * "Hybrid, auto-upgrades": tries the configured LLM provider first, records execution
 * telemetry (live / fallback / offline) so errors never fail silently, and falls back
 * to the deterministic offline engine on any error or timeout.
 */
export class HybridDungeonMaster implements DungeonMaster {
  readonly name: string;
  private readonly offline = new OfflineDungeonMaster();
  private readonly primary: LlmDungeonMaster | null;
  private _telemetry: AiTelemetry;

  constructor(transport: LlmTransport | null, private readonly warn: (msg: string) => void = (m) => console.warn(m)) {
    this.primary = transport ? new LlmDungeonMaster(transport) : null;
    this.name = this.primary ? `hybrid(${this.primary.name} → offline)` : 'offline';
    this._telemetry = {
      configuredProvider: transport ? `${transport.provider}:${transport.model}` : 'none',
      activeMode: this.primary ? 'live' : 'offline',
      lastErrorMessage: null,
      lastCheckedAt: null,
    };
  }

  get usesLlm() { return this.primary !== null; }
  get telemetry(): AiTelemetry { return { ...this._telemetry }; }
  secretQuest(ctx: QuestContext): QuestDraft { return this.offline.secretQuest(ctx); }

  async ping(): Promise<AiPingResult> {
    if (!this.primary) {
      return {
        ok: false,
        configuredProvider: this._telemetry.configuredProvider,
        activeMode: 'offline',
        model: null,
        lastErrorMessage: this._telemetry.lastErrorMessage,
        lastCheckedAt: this._telemetry.lastCheckedAt,
        latencyMs: 0,
        telemetry: this.telemetry,
      };
    }

    const start = Date.now();
    try {
      await this.primary.ping();
      this._telemetry = {
        ...this._telemetry,
        activeMode: 'live',
        lastErrorMessage: null,
        lastCheckedAt: new Date().toISOString(),
      };
      return {
        ok: true,
        configuredProvider: this._telemetry.configuredProvider,
        activeMode: this._telemetry.activeMode,
        model: this.primary.model,
        lastErrorMessage: null,
        lastCheckedAt: this._telemetry.lastCheckedAt,
        latencyMs: Date.now() - start,
        telemetry: this.telemetry,
      };
    } catch (e) {
      const msg = sanitizeTelemetryError(e);
      this._telemetry = {
        ...this._telemetry,
        activeMode: 'fallback',
        lastErrorMessage: msg,
        lastCheckedAt: new Date().toISOString(),
      };
      this.warn(`[system-tactician] ping via ${this.primary.name} failed, using offline engine: ${msg}`);
      return {
        ok: false,
        configuredProvider: this._telemetry.configuredProvider,
        activeMode: this._telemetry.activeMode,
        model: this.primary.model,
        lastErrorMessage: msg,
        lastCheckedAt: this._telemetry.lastCheckedAt,
        latencyMs: Date.now() - start,
        telemetry: this.telemetry,
      };
    }
  }

  private async attempt<T>(label: string, llm: (p: LlmDungeonMaster) => Promise<DMResult<T>>, off: () => Promise<DMResult<T>>): Promise<DMResult<T>> {
    if (this.primary) {
      try {
        const res = await llm(this.primary);
        this._telemetry = {
          ...this._telemetry,
          activeMode: 'live',
          lastErrorMessage: null,
          lastCheckedAt: new Date().toISOString(),
        };
        return res;
      } catch (e) {
        const msg = sanitizeTelemetryError(e);
        this._telemetry = {
          ...this._telemetry,
          activeMode: 'fallback',
          lastErrorMessage: msg,
          lastCheckedAt: new Date().toISOString(),
        };
        this.warn(`[system-tactician] ${label} via ${this.primary.name} failed, using offline engine: ${msg}`);
      }
    }
    return off();
  }

  generateDailyQuests(ctx: QuestContext) { return this.attempt('quests', (p) => p.generateDailyQuests(ctx), () => this.offline.generateDailyQuests(ctx)); }
  generateBriefing(ctx: BriefingContext) { return this.attempt('briefing', (p) => p.generateBriefing(ctx), () => this.offline.generateBriefing(ctx)); }
  generateBoss(ctx: BossContext) { return this.attempt('boss', (p) => p.generateBoss(ctx), () => this.offline.generateBoss(ctx)); }
  generateWeeklyReport(ctx: WeeklyReportContext) { return this.attempt('weekly report', (p) => p.generateWeeklyReport(ctx), () => this.offline.generateWeeklyReport(ctx)); }
  async coach(ctx: CoachContext, history: CoachTurn[], message: string): Promise<DMResult<string>> {
    if (looksLikeCrisis(message)) return { value: CRISIS_REPLY, source: 'offline', provider: 'safety' }; // never route a crisis through a model
    return this.attempt('coach', (p) => p.coach(ctx, history, message), () => this.offline.coach(ctx, history, message));
  }
  generateCustomQuests(
    prompt: string,
    ctx: { characterName: string; level: number; stats: Record<StatName, number>; difficulty: Difficulty; campaignName: string },
  ): Promise<DMResult<Array<{ title: string; description: string; type: QuestType; tags: string[] }>>> {
    return this.attempt(
      'custom quests',
      (p) => p.generateCustomQuests(prompt, ctx),
      () => this.offline.generateCustomQuests(prompt, ctx),
    );
  }
}

type Env = Record<string, string | undefined>;
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/openai';
/**
 * Picks the AI engine from the environment:
 *  • No keys           → offline engine (zero setup, zero cost).
 *  • Keys present      → first of Anthropic → OpenAI → Gemini, automatically.
 *  • DM_PROVIDER=offline|anthropic|openai|gemini|ollama forces a choice.
 */
export function getDungeonMaster(env: Env = process.env, fetchImpl?: typeof fetch): HybridDungeonMaster {
  const forced = env.DM_PROVIDER?.trim().toLowerCase();
  const a = env.ANTHROPIC_API_KEY?.trim(), o = env.OPENAI_API_KEY?.trim(), g = env.GEMINI_API_KEY?.trim();
  const pick = (v?: string) => v?.trim() || undefined;
  const make: Record<string, () => LlmTransport | null> = {
    anthropic: () => (a ? anthropicTransport({ apiKey: a, model: pick(env.ANTHROPIC_MODEL), fetchImpl }) : null),
    openai: () => (o ? openaiTransport({ apiKey: o, model: pick(env.OPENAI_MODEL), baseUrl: pick(env.OPENAI_BASE_URL), reasoningEffort: pick(env.OPENAI_REASONING_EFFORT), fetchImpl }) : null),
    gemini: () => (g ? openaiTransport({ apiKey: g, label: 'gemini', baseUrl: GEMINI_BASE, model: pick(env.GEMINI_MODEL) ?? 'gemini-3.5-flash-lite', reasoningEffort: pick(env.GEMINI_REASONING_EFFORT), fetchImpl }) : null),
    ollama: () => openaiTransport({ apiKey: 'ollama', label: 'ollama', baseUrl: pick(env.OLLAMA_BASE_URL) ?? 'http://localhost:11434/v1', model: pick(env.OLLAMA_MODEL) ?? 'llama3.1', timeoutMs: 60_000, fetchImpl }),
  };
  if (forced === 'offline') return new HybridDungeonMaster(null);
  if (forced && make[forced]) return new HybridDungeonMaster(make[forced]());
  for (const k of ['anthropic', 'openai', 'gemini']) { const t = make[k](); if (t) return new HybridDungeonMaster(t); }
  return new HybridDungeonMaster(null);
}
