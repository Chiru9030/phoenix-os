import { z } from 'zod';
import { api, body } from '@/lib/server/api';
import { VOICE_PRESET_IDS } from '@/lib/audio/voice-presets';
import { synthesizeVoiceAudio } from '@/lib/ai/tts';

const VoiceRequest = z.object({
  text: z.string().trim().min(1, 'Text is required').max(500),
  voice: z.enum(VOICE_PRESET_IDS).optional(),
});

export const POST = api(
  async ({ req, p }) => {
    const input = await body(req, VoiceRequest);
    const prefVoice =
      typeof p.profile.notification_prefs?.voice_preset === 'string'
        ? p.profile.notification_prefs.voice_preset
        : undefined;

    return synthesizeVoiceAudio({
      text: input.text,
      voiceId: input.voice ?? prefVoice,
    });
  },
  { rateLimit: { scope: 'voice', limit: 10, windowSec: 3600 } },
);
