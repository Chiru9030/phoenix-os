'use client';

import * as React from 'react';
import { Loader2, Square, Volume2 } from 'lucide-react';
import { playBriefingVoice, stopSpeaking } from '@/lib/audio/voice';
import { DEFAULT_VOICE_PRESET, type VoicePresetId } from '@/lib/audio/voice-presets';

export function BriefingVoiceButton({
  text,
  voiceId = DEFAULT_VOICE_PRESET,
}: {
  text: string;
  voiceId?: VoicePresetId;
}) {
  const [state, setState] = React.useState<'idle' | 'loading' | 'playing'>('idle');

  React.useEffect(() => () => stopSpeaking(), []);

  async function toggle() {
    if (state === 'loading') return;
    if (state === 'playing') {
      stopSpeaking();
      setState('idle');
      return;
    }

    setState('loading');
    try {
      await playBriefingVoice(text, {
        voiceId,
        onStart: () => setState('playing'),
        onEnd: () => setState('idle'),
        onError: () => setState('idle'),
      });
    } catch {
      setState('idle');
    }
  }

  const label = state === 'playing' ? 'Stop' : state === 'loading' ? 'Loading voice...' : 'Listen';

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={state === 'playing' ? 'Stop briefing audio' : 'Listen to daily briefing'}
      title={state === 'playing' ? 'Stop briefing audio' : 'Play daily briefing'}
      className="inline-flex h-6 shrink-0 items-center gap-1 rounded border border-[#222228] bg-[#111114] px-2 text-[11px] font-medium text-[#A1A1AA] transition-colors hover:border-[#F97316]/60 hover:text-[#FAFAFA]"
    >
      {state === 'loading' ? (
        <Loader2 className="h-3 w-3 animate-spin text-[#F97316]" aria-hidden />
      ) : state === 'playing' ? (
        <Square className="h-2.5 w-2.5 fill-current text-[#F97316]" aria-hidden />
      ) : (
        <Volume2 className="h-3 w-3 text-[#F97316]" aria-hidden />
      )}
      <span>{label}</span>
    </button>
  );
}
