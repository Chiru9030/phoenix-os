import { api } from '@/lib/client/api';
import type { VoicePresetId } from './voice-presets';

/**
 * Voice synthesis client utility.
 * Silent by default: never auto-plays unless explicitly triggered by user action.
 */
let currentUtterance: SpeechSynthesisUtterance | null = null;
let currentAudio: HTMLAudioElement | null = null;
let currentAudioUrl: string | null = null;

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking(): void {
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.src = '';
    } catch {
      // Ignore cleanup failures
    }
    currentAudio = null;
  }
  if (currentAudioUrl) {
    try {
      URL.revokeObjectURL(currentAudioUrl);
    } catch {
      // Ignore revoke errors
    }
    currentAudioUrl = null;
  }
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore cleanup failures
  }
  currentUtterance = null;
}

export function speakText(
  text: string,
  opts?: {
    enabled?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (err: unknown) => void;
  },
): void {
  if (!opts?.enabled || !isSpeechSupported()) {
    opts?.onEnd?.();
    return;
  }

  stopSpeaking();

  const cleaned = text.replace(/[*_#`~]/g, '').trim();
  if (!cleaned) {
    opts.onEnd?.();
    return;
  }

  const utterance = new SpeechSynthesisUtterance(cleaned);
  currentUtterance = utterance;
  utterance.pitch = 1.0;
  utterance.rate = 1.0;

  utterance.onstart = () => opts.onStart?.();
  utterance.onend = () => {
    currentUtterance = null;
    opts.onEnd?.();
  };
  utterance.onerror = (e) => {
    currentUtterance = null;
    opts.onError?.(e);
  };

  void currentUtterance;
  window.speechSynthesis.speak(utterance);
}

interface VoiceApiResponse {
  ok: boolean;
  source: 'gemini-tts' | 'browser';
  mimeType: string | null;
  audioBase64: string | null;
  error: string | null;
}

function base64ToBlob(b64: string, mimeType: string): Blob {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

/**
 * Plays concise coaching/briefing speech via Gemini Neural TTS (/api/voice),
 * gracefully falling back to browser SpeechSynthesis only when invoked explicitly.
 */
export async function playBriefingVoice(
  text: string,
  opts?: {
    voiceId?: VoicePresetId;
    onStart?: () => void;
    onEnd?: (source: 'neural' | 'browser') => void;
    onError?: (err: unknown) => void;
  },
): Promise<'neural' | 'browser'> {
  stopSpeaking();

  const cleaned = text.replace(/[*_#`~]/g, '').trim();
  if (!cleaned) {
    opts?.onEnd?.('browser');
    return 'browser';
  }

  try {
    const res = await api<VoiceApiResponse>('/api/voice', {
      method: 'POST',
      body: { text: cleaned.slice(0, 500), ...(opts?.voiceId ? { voice: opts.voiceId } : {}) },
    });

    if (res.ok && res.audioBase64 && typeof Audio !== 'undefined') {
      const blob = base64ToBlob(res.audioBase64, res.mimeType || 'audio/wav');
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      currentAudio = audio;
      currentAudioUrl = url;

      const finish = () => {
        if (currentAudio === audio) {
          stopSpeaking();
        }
        opts?.onEnd?.('neural');
      };

      audio.onended = finish;
      audio.onerror = () => {
        stopSpeaking();
        speakText(cleaned, {
          enabled: true,
          onStart: opts?.onStart,
          onEnd: () => opts?.onEnd?.('browser'),
          onError: opts?.onError,
        });
      };

      opts?.onStart?.();
      await audio.play();
      return 'neural';
    }
  } catch (err) {
    opts?.onError?.(err);
  }

  speakText(cleaned, {
    enabled: true,
    onStart: opts?.onStart,
    onEnd: () => opts?.onEnd?.('browser'),
    onError: opts?.onError,
  });
  return 'browser';
}
