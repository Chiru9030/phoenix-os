import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const cachedUris = new Map<string, string>();

let activePlayer: AudioPlayer | null = null;
let activeStopCallback: (() => void) | null = null;

function hashKey(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  let padding = 0;
  if (clean.endsWith('==')) padding = 2;
  else if (clean.endsWith('=')) padding = 1;

  const byteLength = (clean.length * 3) / 4 - padding;
  const bytes = new Uint8Array(byteLength);
  let byteIndex = 0;

  for (let i = 0; i < clean.length; i += 4) {
    const a = BASE64_CHARS.indexOf(clean[i]);
    const b = BASE64_CHARS.indexOf(clean[i + 1]);
    const c = clean[i + 2] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 2]);
    const d = clean[i + 3] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 3]);

    const triple = (a << 18) | (b << 12) | (c << 6) | d;
    if (byteIndex < byteLength) bytes[byteIndex++] = (triple >> 16) & 0xff;
    if (byteIndex < byteLength) bytes[byteIndex++] = (triple >> 8) & 0xff;
    if (byteIndex < byteLength) bytes[byteIndex++] = triple & 0xff;
  }

  return bytes;
}

export function getCachedBriefingUri(cacheKey: string): string | null {
  const uri = cachedUris.get(cacheKey);
  if (!uri) return null;
  try {
    const file = new File(uri);
    if (file.exists) return uri;
  } catch {
    // Cache invalidated
  }
  cachedUris.delete(cacheKey);
  return null;
}

export function writeBriefingAudioCache(
  cacheKey: string,
  audioBase64: string,
  mimeType: string | null,
): string {
  const ext = mimeType?.includes('mpeg') ? 'mp3' : 'wav';
  const file = new File(Paths.cache, `phoenix_briefing_${hashKey(cacheKey)}.${ext}`);
  if (!file.exists) {
    file.create({ overwrite: true });
  }
  file.write(base64ToBytes(audioBase64));
  cachedUris.set(cacheKey, file.uri);
  return file.uri;
}

export function stopActiveAudio(): void {
  if (activePlayer) {
    try {
      activePlayer.pause();
      activePlayer.remove();
    } catch {
      // Ignore cleanup errors
    }
    activePlayer = null;
  }
  if (activeStopCallback) {
    const cb = activeStopCallback;
    activeStopCallback = null;
    cb();
  }
}

export async function playAudioUri(uri: string, onEnd: () => void): Promise<void> {
  stopActiveAudio();

  await setAudioModeAsync({
    playsInSilentMode: true,
    interruptionMode: 'duckOthers',
  }).catch(() => {});

  const player = createAudioPlayer(uri);
  activePlayer = player;
  activeStopCallback = onEnd;

  const sub = player.addListener('playbackStatusUpdate', (status) => {
    if (status.didJustFinish) {
      sub.remove();
      if (activePlayer === player) {
        try {
          player.remove();
        } catch {
          // Ignore
        }
        activePlayer = null;
      }
      if (activeStopCallback === onEnd) {
        activeStopCallback = null;
      }
      onEnd();
    }
  });

  player.play();
}
