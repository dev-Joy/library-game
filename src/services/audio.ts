/**
 * Web Audio 기반 절차적 효과음(CC0, 외부 파일 없음).
 * 첫 사용자 제스처 전에는 AudioContext를 만들지 않고, 실패·차단 시 무음으로 폴백한다.
 */
export type SfxKey = "pickup" | "place" | "success" | "fail" | "dayEnd";

const MUTE_KEY = "library-game.muted.v1";

type AudioContextCtor = typeof AudioContext;

function readMuted(): boolean {
  try {
    return globalThis.localStorage?.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

function audioContextCtor(): AudioContextCtor | null {
  if (typeof globalThis.AudioContext === "function") {
    return globalThis.AudioContext;
  }
  const legacy = (globalThis as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
  return legacy ?? null;
}

let context: AudioContext | null = null;
let muted = readMuted();
let enabled = true;

function ensureContext(): AudioContext | null {
  if (!enabled) {
    return null;
  }
  if (context) {
    return context;
  }
  const Ctor = audioContextCtor();
  if (!Ctor) {
    return null;
  }
  try {
    context = new Ctor();
  } catch {
    context = null;
  }
  return context;
}

interface NoteSpec {
  freq: number;
  delay: number;
  duration: number;
  type: OscillatorType;
  gain: number;
}

const SFX_NOTES: Record<SfxKey, NoteSpec[]> = {
  pickup: [{ freq: 660, delay: 0, duration: 0.08, type: "triangle", gain: 0.07 }],
  place: [
    { freq: 440, delay: 0, duration: 0.07, type: "square", gain: 0.05 },
    { freq: 330, delay: 0.06, duration: 0.09, type: "square", gain: 0.04 },
  ],
  success: [
    { freq: 523.25, delay: 0, duration: 0.1, type: "sine", gain: 0.08 },
    { freq: 659.25, delay: 0.09, duration: 0.1, type: "sine", gain: 0.08 },
    { freq: 783.99, delay: 0.18, duration: 0.16, type: "sine", gain: 0.09 },
  ],
  fail: [
    { freq: 220, delay: 0, duration: 0.12, type: "sawtooth", gain: 0.06 },
    { freq: 164.81, delay: 0.1, duration: 0.18, type: "sawtooth", gain: 0.06 },
  ],
  dayEnd: [
    { freq: 392, delay: 0, duration: 0.14, type: "triangle", gain: 0.07 },
    { freq: 523.25, delay: 0.14, duration: 0.14, type: "triangle", gain: 0.08 },
    { freq: 659.25, delay: 0.28, duration: 0.24, type: "triangle", gain: 0.09 },
  ],
};

function schedule(ctx: AudioContext, notes: NoteSpec[]): void {
  const now = ctx.currentTime;
  for (const note of notes) {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = now + note.delay;
    const end = start + note.duration;
    oscillator.type = note.type;
    oscillator.frequency.setValueAtTime(note.freq, start);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(note.gain, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(end + 0.02);
  }
}

export const audio = {
  play(key: SfxKey): void {
    if (muted) {
      return;
    }
    const ctx = ensureContext();
    if (!ctx) {
      return;
    }
    const run = (): void => {
      try {
        schedule(ctx, SFX_NOTES[key]);
      } catch {
        // 무음 폴백.
      }
    };
    if (ctx.state === "suspended") {
      void ctx
        .resume()
        .then(run)
        .catch(() => {});
      return;
    }
    run();
  },
  setMuted(next: boolean): void {
    muted = next;
    try {
      globalThis.localStorage?.setItem(MUTE_KEY, next ? "1" : "0");
    } catch {
      // 무시.
    }
  },
  isMuted(): boolean {
    return muted;
  },
  /** 첫 사용자 제스처에서 호출해 자동재생 정책을 해제한다. */
  unlock(): void {
    const ctx = ensureContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
  },
  /** 테스트용. */
  setEnabledForTest(next: boolean): void {
    enabled = next;
  },
};
