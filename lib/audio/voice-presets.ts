export const VOICE_PRESET_IDS = ['christopher', 'andrew', 'aria', 'ryan'] as const;
export type VoicePresetId = (typeof VOICE_PRESET_IDS)[number];

export const DEFAULT_VOICE_PRESET: VoicePresetId = 'christopher';

export interface VoicePreset {
  id: VoicePresetId;
  label: string;
  description: string;
  geminiVoice: string;
  sourceVoice: string;
}

/**
 * Curated narrator voice presets ported from Automated Video Creation (remotion-video-pipeline)
 * and mapped cleanly to Gemini 3.8 Neural TTS prebuilt voices.
 */
export const VOICE_PRESETS: readonly VoicePreset[] = [
  {
    id: 'christopher',
    label: 'Christopher · Deep Anchor',
    description: 'Authoritative, grounded daily briefing voice',
    geminiVoice: 'Charon',
    sourceVoice: 'en-US-ChristopherNeural',
  },
  {
    id: 'andrew',
    label: 'Andrew · Strategist',
    description: 'Warm, articulate daily execution coach',
    geminiVoice: 'Orus',
    sourceVoice: 'en-US-AndrewNeural',
  },
  {
    id: 'aria',
    label: 'Aria · Clear Coach',
    description: 'Crisp, focused pacing for quick check-ins',
    geminiVoice: 'Kore',
    sourceVoice: 'en-US-AriaNeural',
  },
  {
    id: 'ryan',
    label: 'Ryan · Calm Mentor',
    description: 'Measured, direct debrief narrator',
    geminiVoice: 'Puck',
    sourceVoice: 'en-GB-RyanNeural',
  },
];

export function resolveVoicePreset(id?: string | null): VoicePreset {
  return VOICE_PRESETS.find((v) => v.id === id) ?? VOICE_PRESETS[0];
}
