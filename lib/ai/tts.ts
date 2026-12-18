import { sanitizeTelemetryError } from './hybrid';
import { cleanText } from './sanitize';
import { resolveVoicePreset, type VoicePresetId } from '@/lib/audio/voice-presets';

export interface VoiceSynthResult {
  ok: boolean;
  source: 'gemini-tts' | 'browser';
  voice: VoicePresetId;
  model: string | null;
  mimeType: string | null;
  audioBase64: string | null;
  latencyMs: number;
  error: string | null;
}

const DEFAULT_TTS_MODEL = 'gemini-3.8-flash-lite-tts';

/**
 * Generates concise WAV speech via Gemini 3.8 Neural TTS, degrading cleanly to
 * browser speech synthesis metadata if no key is set or the upstream call fails.
 */
export async function synthesizeVoiceAudio(opts: {
  text: string;
  voiceId?: string | null;
  apiKey?: string;
  model?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<VoiceSynthResult> {
  const preset = resolveVoicePreset(opts.voiceId);
  const apiKey = (opts.apiKey ?? process.env.GEMINI_API_KEY)?.trim();
  const model = (opts.model ?? process.env.GEMINI_TTS_MODEL)?.trim() || DEFAULT_TTS_MODEL;
  const cleaned = cleanText(opts.text.replace(/[*_#`~]/g, ''), 500);

  if (!cleaned) {
    return {
      ok: false,
      source: 'browser',
      voice: preset.id,
      model: null,
      mimeType: null,
      audioBase64: null,
      latencyMs: 0,
      error: 'No speakable text provided.',
    };
  }

  if (!apiKey) {
    return {
      ok: false,
      source: 'browser',
      voice: preset.id,
      model: null,
      mimeType: null,
      audioBase64: null,
      latencyMs: 0,
      error: 'GEMINI_API_KEY is not configured.',
    };
  }

  const f = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 12_000;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  const start = Date.now();

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await f(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: cleaned }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: preset.geminiVoice },
            },
          },
        },
      }),
      signal: ctl.signal,
    });

    const raw = await res.text();
    if (!res.ok) {
      return {
        ok: false,
        source: 'browser',
        voice: preset.id,
        model,
        mimeType: null,
        audioBase64: null,
        latencyMs: Date.now() - start,
        error: sanitizeTelemetryError(new Error(`HTTP ${res.status}: ${raw.slice(0, 140)}`)),
      };
    }

    const parsed = JSON.parse(raw) as {
      candidates?: Array<{
        content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> };
      }>;
    };
    const inline = parsed.candidates?.[0]?.content?.parts?.find((part) => part.inlineData?.data)?.inlineData;
    if (!inline?.data) {
      return {
        ok: false,
        source: 'browser',
        voice: preset.id,
        model,
        mimeType: null,
        audioBase64: null,
        latencyMs: Date.now() - start,
        error: 'TTS response returned no audio payload.',
      };
    }

    return {
      ok: true,
      source: 'gemini-tts',
      voice: preset.id,
      model,
      mimeType: inline.mimeType || 'audio/wav',
      audioBase64: inline.data,
      latencyMs: Date.now() - start,
      error: null,
    };
  } catch (e) {
    const msg =
      e instanceof Error && e.name === 'AbortError'
        ? 'TTS request timed out.'
        : sanitizeTelemetryError(e);
    return {
      ok: false,
      source: 'browser',
      voice: preset.id,
      model,
      mimeType: null,
      audioBase64: null,
      latencyMs: Date.now() - start,
      error: msg,
    };
  } finally {
    clearTimeout(timer);
  }
}
