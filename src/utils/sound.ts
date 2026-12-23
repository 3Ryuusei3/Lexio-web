import useGameStore from "../store/useGameStore";

/**
 * Sound on/off. iOS ignores HTMLAudioElement.volume (it always plays at the
 * device volume), so "off" must mean "don't play at all", not volume 0.
 */
export function isSoundOn(): boolean {
  const { volume, players, role } = useGameStore.getState();
  // Players in a room are always silent (the host's screen has the sound)
  if (players === "multi" && role === "player") return false;
  return volume > 0;
}

/*
 * Effects go through the Web Audio API: each sound is decoded once and then
 * played from memory. Playing (and rewinding) an <audio> element for every
 * word made phones stutter, iOS above all (typing and sending words got
 * slow with the sound on). The <audio> element is only the fallback where
 * Web Audio isn't available (on iOS it would also list the page in the Now
 * Playing controls).
 */
type AudioContextClass = typeof AudioContext;
let context: AudioContext | null = null;
const buffers = new Map<string, AudioBuffer>();
const loading = new Map<string, Promise<void>>();

function getContext(): AudioContext | null {
  if (context) return context;
  if (typeof window === "undefined") return null;
  const Ctx: AudioContextClass | undefined =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextClass })
      .webkitAudioContext;
  if (!Ctx) return null;
  try {
    context = new Ctx();
  } catch {
    return null;
  }
  return context;
}

/*
 * Battery: a running AudioContext keeps the phone's audio hardware awake
 * (rendering silence) even when nothing plays. So it only runs while a sound
 * is playing and is suspended a few seconds after the last one ends, when
 * the page goes to the background, and it is never woken with the sound off.
 */
const IDLE_MS = 4000;
let playing = 0;
let idleTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSuspend() {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    idleTimer = null;
    if (playing === 0 && context?.state === "running") {
      void context.suspend().catch(() => {});
    }
  }, IDLE_MS);
}

function resumeContext(ctx: AudioContext) {
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
  scheduleSuspend();
}

/*
 * Preloads asked for before the first tap / key wait for it: creating an
 * AudioContext before a gesture makes browsers warn in the console
 * ("AudioContext was prevented from starting automatically").
 */
const pendingPreloads = new Set<string>();
function hasUserGesture(): boolean {
  if (typeof navigator === "undefined") return true;
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  // Browsers without userActivation: assume yes (old behaviour)
  return ua ? ua.hasBeenActive : true;
}

// Browsers start audio "suspended" until a tap / key: wake it up then
// (a resume inside a gesture is what unlocks it on iOS).
// iOS: play like media (as the <audio> music does), not muted by the
// silent switch only for the effects.
if (typeof window !== "undefined") {
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  const setSession = (type: string) => {
    try {
      if (nav.audioSession && nav.audioSession.type !== type) nav.audioSession.type = type;
    } catch {
      /* not supported */
    }
  };
  setSession("playback");
  const wake = () => {
    if (!isSoundOn()) return;
    const ctx = getContext();
    if (ctx) resumeContext(ctx);
    // Decode what was asked for before the first gesture
    if (ctx && pendingPreloads.size) {
      const urls = [...pendingPreloads];
      pendingPreloads.clear();
      urls.forEach(preloadSound);
    }
  };
  for (const ev of ["pointerdown", "keydown", "touchend"]) {
    window.addEventListener(ev, wake, { capture: true, passive: true });
  }
  // In the background: silence, and the page lets go of the "playback"
  // session, so iOS doesn't list LEXIO in its Now Playing controls
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (context?.state === "running") void context.suspend().catch(() => {});
      setSession("auto");
      try {
        if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "none";
      } catch {
        /* not supported */
      }
    } else {
      setSession("playback");
    }
  });
}

// Same key for "/assets/hit.mp3" and its full URL (audio.src is absolute)
const keyOf = (src: string) => {
  try {
    return new URL(src, window.location.href).href;
  } catch {
    return src;
  }
};

/** Decodes a sound in advance so its first play is already instant */
export function preloadSound(url: string) {
  // Sound off: no AudioContext at all (the first play after turning it on
  // decodes the sound then)
  if (!isSoundOn()) return;
  const src = keyOf(url);
  if (!context && !hasUserGesture()) {
    pendingPreloads.add(src);
    return;
  }
  const ctx = getContext();
  if (!ctx || buffers.has(src) || loading.has(src)) return;
  const job = fetch(src)
    .then((r) => r.arrayBuffer())
    .then(
      (data) =>
        new Promise<AudioBuffer>((resolve, reject) =>
          // Callback form: older Safari has no promise version
          ctx.decodeAudioData(data, resolve, reject),
        ),
    )
    .then((buffer) => {
      buffers.set(src, buffer);
    })
    .catch(() => {})
    .finally(() => loading.delete(src));
  loading.set(src, job);
}

/** Starts a decoded sound through Web Audio; false if it isn't decoded yet */
/** What each sound has playing right now (stopSound cuts it) */
const live = new Map<string, Set<AudioBufferSourceNode>>();

function playBuffer(src: string, gain: number, rate = 1, offset = 0): boolean {
  const ctx = getContext();
  const buffer = buffers.get(src);
  if (!ctx || !buffer) return false;
  resumeContext(ctx);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  playing++;
  let set = live.get(src);
  if (!set) live.set(src, (set = new Set()));
  set.add(source);
  source.onended = () => {
    set.delete(source);
    playing = Math.max(0, playing - 1);
    scheduleSuspend();
  };
  const node = ctx.createGain();
  node.gain.value = Math.max(0, Math.min(1, gain));
  source.connect(node).connect(ctx.destination);
  source.start(0, Math.max(0, Math.min(offset, buffer.duration)));
  return true;
}

/** A sound not decoded yet still plays if it's ready this soon (later it
 *  would come out of step with what it was for) */
const LATE_MS = 700;

/**
 * Plays a sound through Web Audio, decoding it first if needed. Never
 * through an <audio> element when Web Audio exists: on iOS a media element
 * puts the page in the Now Playing controls (lock screen, Control Center),
 * as if the game were a song. True if Web Audio handles it.
 */
function playDecoded(src: string, gain: () => number, rate?: number, offset = 0): boolean {
  if (!getContext()) return false;
  if (playBuffer(src, gain(), rate, offset)) return true;
  const asked = Date.now();
  preloadSound(src);
  void loading.get(src)?.then(() => {
    if (Date.now() - asked <= LATE_MS && isSoundOn() && (stoppedAt.get(src) ?? 0) < asked) playBuffer(src, gain(), rate, offset ? offset + (Date.now() - asked) / 1000 : 0);
  });
  return true;
}

/** Cuts a sound that is playing (Web Audio and its <audio> element): a
 *  countdown when the level ends before it does */
export function stopSound(audio: HTMLAudioElement | null | undefined) {
  if (!audio) return;
  const src = audio.src ? keyOf(audio.src) : "";
  stoppedAt.set(src, Date.now());
  for (const source of live.get(src) ?? []) {
    try {
      source.stop();
    } catch {
      /* already over */
    }
  }
  try {
    audio.pause();
    audio.currentTime = 0;
  } catch {
    /* not loaded yet */
  }
}
const stoppedAt = new Map<string, number>();

/** Plays a sound effect from `offset` seconds into it (a countdown that
 *  follows a clock that gained or lost seconds), only when the sound is on */
export function playSoundFrom(audio: HTMLAudioElement | null | undefined, offset: number) {
  if (!audio || !isSoundOn()) return;
  const src = audio.src ? keyOf(audio.src) : "";
  if (src && playDecoded(src, () => audio.volume, undefined, offset)) return;
  try {
    audio.currentTime = Math.max(0, offset);
  } catch {
    /* not loaded yet */
  }
  audio.play().catch(() => {});
}

/** Plays a sound effect from the start, only when the sound is on */
export function playSound(audio: HTMLAudioElement | null | undefined) {
  if (!audio || !isSoundOn()) return;
  const src = audio.src ? keyOf(audio.src) : "";
  if (src && playDecoded(src, () => audio.volume)) return;
  // No Web Audio (very old browsers): the <audio> element itself
  try {
    audio.currentTime = 0;
  } catch {
    /* not loaded yet */
  }
  audio.play().catch(() => {});
}

/**
 * Plays a sound by its URL at the game's volume (times `volume`), and with
 * `rate` above 1 higher and faster. Only when the sound is on. Until it is
 * decoded it plays through a throwaway <audio> element.
 */
export function playUrl(url: string, opts: { volume?: number; rate?: number } = {}) {
  if (!isSoundOn()) return;
  const gain = () => useGameStore.getState().volume * (opts.volume ?? 1);
  if (playDecoded(keyOf(url), gain, opts.rate)) return;
  // (no <audio> outside a browser: the game's logic runs in the tests too)
  if (typeof Audio === "undefined") return;
  const audio = new Audio(url);
  audio.volume = Math.max(0, Math.min(1, gain()));
  if (opts.rate) audio.playbackRate = opts.rate;
  audio.play().catch(() => {});
}

/**
 * A sound that loops with no gap (an <audio loop> leaves a short silence
 * between the end and the start of an mp3). Decodes on first play and fades
 * in once decoded; only where there is no Web Audio is it an <audio loop>.
 */
export function createLoop(url: string) {
  let source: AudioBufferSourceNode | null = null;
  let node: GainNode | null = null;
  let fallback: HTMLAudioElement | null = null;
  let volume = 0;
  let wanted = false;

  /** Starts the decoded loop at `offset` seconds, fading in over `fade` */
  const startBuffer = (offset = 0, fade = 0) => {
    const ctx = getContext();
    const buffer = buffers.get(keyOf(url));
    if (!ctx || !buffer || source) return false;
    resumeContext(ctx);
    node = ctx.createGain();
    if (fade > 0) {
      node.gain.setValueAtTime(0, ctx.currentTime);
      node.gain.linearRampToValueAtTime(volume, ctx.currentTime + fade);
    } else {
      node.gain.value = volume;
    }
    source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(node).connect(ctx.destination);
    source.start(0, offset % buffer.duration);
    // A loop keeps the context awake (it counts as playing)
    playing++;
    return true;
  };
  const stopBuffer = () => {
    if (!source) return;
    try {
      source.stop();
    } catch {
      /* already stopped */
    }
    source.disconnect();
    source = null;
    node = null;
    playing = Math.max(0, playing - 1);
    scheduleSuspend();
  };

  return {
    play() {
      wanted = true;
      if (!isSoundOn() || volume <= 0) return;
      if (source) {
        const ctx = getContext();
        if (ctx) resumeContext(ctx);
        return;
      }
      if (startBuffer()) return;
      // Not decoded yet: it starts (fading in) once it is. Not through an
      // <audio> meanwhile: on iOS that lists the page in Now Playing
      if (getContext()) {
        preloadSound(url);
        void loading.get(keyOf(url))?.then(() => {
          if (wanted && isSoundOn() && volume > 0) startBuffer(0, 0.6);
        });
        return;
      }
      // No Web Audio: an <audio loop>
      if (!fallback) {
        fallback = new Audio(url);
        fallback.loop = true;
      }
      fallback.volume = volume;
      fallback.play().catch(() => {});
    },
    pause() {
      wanted = false;
      fallback?.pause();
      stopBuffer();
    },
    setVolume(v: number) {
      volume = Math.max(0, Math.min(1, v));
      if (node) {
        const ctx = getContext();
        if (ctx) node.gain.setTargetAtTime(volume, ctx.currentTime, 0.02);
        else node.gain.value = volume;
      }
      if (fallback) fallback.volume = volume;
    },
    get playing() {
      return !!source || (!!fallback && !fallback.paused);
    },
  };
}

/**
 * Several loops of the same length played in step (layers of one piece of
 * music), each with its own level that can fade. Only through Web Audio:
 * silent until every layer is decoded (then it fades in), and silent where
 * there is no Web Audio.
 */
export function createLayeredLoop(urls: string[]) {
  let sources: AudioBufferSourceNode[] = [];
  let gains: GainNode[] = [];
  const levels = urls.map(() => 0);
  let rate = 1;
  let wanted = false;
  let loadTried = false;

  const start = () => {
    const ctx = getContext();
    if (!ctx || sources.length || !wanted || !isSoundOn()) return;
    const decoded = urls.map((u) => buffers.get(keyOf(u)));
    if (decoded.some((b) => !b)) {
      // Decode them, then try again (once: a failed download stays silent)
      if (loadTried) return;
      loadTried = true;
      urls.forEach(preloadSound);
      void Promise.all(urls.map((u) => loading.get(keyOf(u)))).then(start);
      return;
    }
    resumeContext(ctx);
    const at = ctx.currentTime + 0.05;
    decoded.forEach((buffer, i) => {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(levels[i], at + 1.5);
      const source = ctx.createBufferSource();
      source.buffer = buffer!;
      source.loop = true;
      source.playbackRate.value = rate;
      source.connect(gain).connect(ctx.destination);
      source.start(at);
      sources.push(source);
      gains.push(gain);
    });
    playing++;
  };

  const stop = () => {
    if (!sources.length) return;
    const ctx = getContext();
    const now = ctx?.currentTime ?? 0;
    sources.forEach((source, i) => {
      // A short fade, not a click
      gains[i].gain.cancelScheduledValues(now);
      gains[i].gain.setTargetAtTime(0, now, 0.08);
      try {
        source.stop(now + 0.4);
      } catch {
        /* already stopped */
      }
    });
    sources = [];
    gains = [];
    playing = Math.max(0, playing - 1);
    scheduleSuspend();
  };

  return {
    play() {
      wanted = true;
      if (sources.length) {
        const ctx = getContext();
        if (ctx) resumeContext(ctx);
        return;
      }
      start();
    },
    pause() {
      wanted = false;
      stop();
    },
    /** Layer `i` to level `v` (0–1), fading over about `fade` seconds */
    setLevel(i: number, v: number, fade = 0.3) {
      levels[i] = Math.max(0, Math.min(1, v));
      const ctx = getContext();
      const gain = gains[i];
      if (!ctx || !gain) return;
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setTargetAtTime(levels[i], ctx.currentTime, Math.max(0.01, fade / 3));
    },
    /** How fast it goes (1: as recorded), all the layers at once: they stay
     *  in step */
    setRate(next: number) {
      if (rate === next) return;
      rate = next;
      const now = getContext()?.currentTime ?? 0;
      sources.forEach((source) => source.playbackRate.setTargetAtTime(rate, now, 0.3));
    },
    /** Not needed any more: its decoded audio is let go (15 to 20 MB a tune) */
    dispose() {
      wanted = false;
      stop();
      urls.forEach((u) => buffers.delete(keyOf(u)));
    },
    get playing() {
      return sources.length > 0;
    },
  };
}
