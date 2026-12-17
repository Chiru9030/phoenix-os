/**
 * Web Speech API voice utility.
 * Disabled by default; remains silent unless explicitly invoked with `enabled: true`.
 */
let currentUtterance: SpeechSynthesisUtterance | null = null;

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking(): void {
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
  }
): void {
  if (!opts?.enabled || !isSpeechSupported()) {
    opts?.onEnd?.();
    return;
  }

  stopSpeaking();

  const cleaned = text.replace(/[*_#`~]/g, '').trim();
  if (!cleaned) return;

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
