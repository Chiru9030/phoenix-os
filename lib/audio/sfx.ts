// Sound effects synthesized with the Web Audio API (muted by default unless enabled in Settings).
export type Sfx = 'click' | 'complete' | 'coin' | 'levelup' | 'achievement' | 'boss' | 'error';
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(c: AudioContext, freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.08) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, c.currentTime + start);
  g.gain.setValueAtTime(0.0001, c.currentTime + start);
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + start);
  o.stop(c.currentTime + start + dur + 0.05);
}

const NOTES: Record<Sfx, [number, number, number, OscillatorType?, number?][]> = {
  click: [[660, 0, 0.05, 'triangle', 0.05]],
  coin: [[988, 0, 0.06, 'sine', 0.05], [1319, 0.05, 0.14, 'sine', 0.05]],
  complete: [[523, 0, 0.1, 'triangle', 0.07], [784, 0.1, 0.18, 'triangle', 0.07]],
  levelup: [[440, 0, 0.12, 'triangle', 0.08], [554, 0.1, 0.12, 'triangle', 0.08], [659, 0.2, 0.14, 'triangle', 0.08], [880, 0.34, 0.35, 'sine', 0.1]],
  achievement: [[784, 0, 0.1, 'sine', 0.07], [1047, 0.1, 0.24, 'sine', 0.08]],
  boss: [[147, 0, 0.2, 'triangle', 0.07], [220, 0.18, 0.35, 'triangle', 0.08]],
  error: [[196, 0, 0.12, 'triangle', 0.05], [147, 0.1, 0.16, 'triangle', 0.05]],
};

export function playSfx(name: Sfx, enabled = false) {
  if (!enabled) return;
  try {
    const c = audio();
    if (!c) return;
    for (const [f, s, d, t, v] of NOTES[name]) tone(c, f, s, d, t ?? 'sine', v ?? 0.08);
  } catch {
    /* audio is optional, never an error */
  }
}
