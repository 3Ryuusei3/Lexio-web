/*
 * LEXIO sound synth: every sound of the game computed sample by sample, with
 * no samples or libraries. The same file runs in the browser (sound test
 * page, as a <script>) and in Node (render.cjs writes the mp3 files).
 *
 * Three packs (arcade, caramelo, neon), each with the 8 effects and the
 * start screen music. Everything is deterministic (seeded random), so the
 * page and the rendered files sound the same.
 */
(function (root) {
  "use strict";
  const SR = 44100;
  const TAU = Math.PI * 2;

  // ---------- basics ----------
  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function midi(n) {
    if (typeof n === "number") return n;
    const m = /^([A-G])(#|b)?(-?\d)$/.exec(n);
    if (!m) throw new Error("bad note " + n);
    return 12 * (+m[3] + 1) + PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  }
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // Strings are notes ("C5"), numbers are Hz
  const hz = (n) => (typeof n === "number" ? n : mtof(midi(n)));
  const len = (s) => Math.max(1, Math.ceil(s * SR));
  const mix = (sec) => new Float32Array(len(sec));

  function put(dst, src, at, g) {
    const o = Math.round((at || 0) * SR);
    const gain = g == null ? 1 : g;
    const n = Math.min(src.length, dst.length - o);
    for (let i = Math.max(0, -o); i < n; i++) dst[o + i] += src[i] * gain;
    return dst;
  }
  function sum(list) {
    let n = 0;
    for (const x of list) n = Math.max(n, x.length);
    const out = new Float32Array(n);
    for (const x of list) put(out, x, 0);
    return out;
  }

  // polyBLEP: removes most of the aliasing of naive saw / square
  function blep(t, dt) {
    if (t < dt) {
      t /= dt;
      return t + t - t * t - 1;
    }
    if (t > 1 - dt) {
      t = (t - 1) / dt;
      return t * t + t + t + 1;
    }
    return 0;
  }

  function env(t, dur, a, d, s, r) {
    let v = t < a ? t / a : d ? s + (1 - s) * Math.exp(-(t - a) / d) : 1;
    const rem = dur - t;
    if (rem < r) v *= Math.max(0, rem / r);
    return v;
  }

  /**
   * One voice. o: type (sine|square|tri|saw|noise|cnoise), f, f2 + glide
   * (exponential slide), dur, a / d / s / r, vol, duty, det (cents, one
   * voice each), vib / vibRate / vibDelay, trem / tremRate, seed.
   */
  function osc(o) {
    const dur = o.dur;
    const n = len(dur);
    const out = new Float32Array(n);
    const f1 = hz(o.f == null ? 440 : o.f);
    const f2 = o.f2 != null ? hz(o.f2) : f1;
    const gt = o.glide || dur;
    const dets = o.det || [0];
    const type = o.type || "sine";
    const duty = o.duty == null ? 0.5 : o.duty;
    const a = o.a == null ? 0.004 : o.a;
    const d = o.d || 0;
    const s = o.s == null ? (d ? 0 : 1) : o.s;
    const r = o.r == null ? 0.02 : o.r;
    const vol = o.vol == null ? 1 : o.vol;
    const vib = o.vib || 0;
    const vr = o.vibRate || 6;
    const vd = o.vibDelay || 0;
    const trem = o.trem || 0;
    const tr = o.tremRate || 8;
    const rand = rng(o.seed || 1);
    const norm = 1 / Math.sqrt(dets.length);
    for (let k = 0; k < dets.length; k++) {
      let ph = dets.length > 1 ? rand() : 0;
      let held = rand() * 2 - 1;
      const dm = Math.pow(2, dets[k] / 1200);
      for (let i = 0; i < n; i++) {
        const t = i / SR;
        let f = f1 === f2 ? f1 : f1 * Math.pow(f2 / f1, Math.min(1, t / gt));
        if (vib && t > vd) f *= 1 + vib * Math.min(1, (t - vd) * 4) * Math.sin(TAU * vr * (t - vd));
        f *= dm;
        const dt = Math.min(0.5, f / SR);
        ph += dt;
        let wrapped = false;
        if (ph >= 1) {
          ph -= Math.floor(ph);
          wrapped = true;
        }
        let v;
        switch (type) {
          case "square":
            v = (ph < duty ? 1 : -1) + blep(ph, dt) - blep((ph - duty + 1) % 1, dt);
            break;
          case "tri":
            v = 1 - 4 * Math.abs(ph - 0.5);
            break;
          case "saw":
            v = 2 * ph - 1 - blep(ph, dt);
            break;
          case "noise":
            v = rand() * 2 - 1;
            break;
          case "cnoise": // chip noise: a new random value each period
            if (wrapped) held = rand() * 2 - 1;
            v = held;
            break;
          default:
            v = Math.sin(TAU * ph);
        }
        out[i] += v * norm;
      }
    }
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let g = env(t, dur, a, d, s, r) * vol;
      if (trem) g *= 1 - trem * (0.5 + 0.5 * Math.sin(TAU * tr * t));
      out[i] *= g;
    }
    return out;
  }

  /** FM voice (bells, electric piano). o: f, ratio, index, idec, ratio2, index2, idec2 */
  function fm(o) {
    const dur = o.dur;
    const n = len(dur);
    const out = new Float32Array(n);
    const f = hz(o.f);
    const a = o.a == null ? 0.002 : o.a;
    const d = o.d || 0;
    const s = o.s == null ? (d ? 0 : 1) : o.s;
    const r = o.r == null ? 0.03 : o.r;
    const vol = o.vol == null ? 1 : o.vol;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let m = Math.sin(TAU * f * o.ratio * t) * o.index * Math.exp(-t / o.idec);
      if (o.ratio2) m += Math.sin(TAU * f * o.ratio2 * t) * o.index2 * Math.exp(-t / o.idec2);
      out[i] = Math.sin(TAU * f * t + m) * env(t, dur, a, d, s, r) * vol;
    }
    return out;
  }

  /** Biquad (RBJ). fc: Hz or a function of time in seconds */
  function filt(x, type, fc, q) {
    const Q = q || 0.707;
    const y = new Float32Array(x.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    let b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
    const fn = typeof fc === "function" ? fc : null;
    for (let i = 0; i < x.length; i++) {
      if (i === 0 || (fn && i % 16 === 0)) {
        const f = Math.min(SR * 0.45, Math.max(20, fn ? fn(i / SR) : fc));
        const w = (TAU * f) / SR;
        const cs = Math.cos(w);
        const al = Math.sin(w) / (2 * Q);
        const a0 = 1 + al;
        if (type === "lowpass") {
          b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = (1 - cs) / 2;
        } else if (type === "highpass") {
          b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = (1 + cs) / 2;
        } else {
          b0 = al; b1 = 0; b2 = -al;
        }
        b0 /= a0; b1 /= a0; b2 /= a0;
        a1 = (-2 * cs) / a0;
        a2 = (1 - al) / a0;
      }
      const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = v;
      y[i] = v;
    }
    return y;
  }

  /** Feedback echo; the output is longer by tail seconds */
  function echo(x, time, fb, wet, tail) {
    const N = x.length + len(tail == null ? time * 4 : tail);
    const D = len(time);
    const e = new Float32Array(N);
    const out = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      if (i >= D) e[i] = (i - D < x.length ? x[i - D] : 0) + fb * e[i - D];
      out[i] = (i < x.length ? x[i] : 0) + wet * e[i];
    }
    return out;
  }

  /** Mono Freeverb */
  function verb(x, o) {
    const room = o.room == null ? 0.84 : o.room;
    const damp = o.damp == null ? 0.25 : o.damp;
    const wet = o.wet == null ? 0.25 : o.wet;
    const N = x.length + len(o.tail == null ? 1.5 : o.tail);
    const out = new Float32Array(N);
    const w = new Float32Array(N);
    for (const L of [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617]) {
      const buf = new Float32Array(L);
      let idx = 0, store = 0;
      for (let i = 0; i < N; i++) {
        const inp = (i < x.length ? x[i] : 0) * 0.015;
        const v = buf[idx];
        store = v * (1 - damp) + store * damp;
        buf[idx] = inp + store * room;
        if (++idx >= L) idx = 0;
        w[i] += v;
      }
    }
    for (const L of [556, 441, 341, 225]) {
      const buf = new Float32Array(L);
      let idx = 0;
      for (let i = 0; i < N; i++) {
        const b = buf[idx];
        const v = -w[i] + b;
        buf[idx] = w[i] + b * 0.5;
        if (++idx >= L) idx = 0;
        w[i] = v;
      }
    }
    for (let i = 0; i < N; i++) out[i] = (i < x.length ? x[i] : 0) + w[i] * wet * 3;
    return out;
  }

  /**
   * Level: the loud part of every sound (90th percentile of 50 ms windows)
   * at the same RMS, never past the peak; soft clip; then trim the silent
   * end and fade it out (loops keep their full length, no fade).
   */
  function finish(x, peak, loop) {
    const P = peak || 0.9;
    const W = len(0.05);
    const wins = [];
    let m = 0;
    for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
    for (let i = 0; i + W <= x.length; i += W) {
      let e = 0;
      for (let j = i; j < i + W; j++) e += x[j] * x[j];
      wins.push(Math.sqrt(e / W));
    }
    wins.sort((a, b) => a - b);
    const loud = wins.length ? wins[Math.floor(wins.length * 0.9)] : m;
    const g = m > 0 ? Math.min((P * 1.3) / m, (loop ? 0.17 : 0.2) / Math.max(loud, 1e-6)) : 1;
    const k = P / Math.tanh(1.3);
    let last = 0;
    const out = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) {
      out[i] = Math.tanh((x[i] * g * 1.3) / P) * k;
      if (Math.abs(out[i]) > 0.0015) last = i;
    }
    if (loop) return out;
    const end = Math.min(out.length, last + len(0.03));
    const fade = len(0.03);
    for (let i = Math.max(0, end - fade); i < end; i++) out[i] *= (end - i) / fade;
    return out.subarray(0, end);
  }

  // ---------- instruments ----------
  const sq = (n, dur, o) =>
    osc(Object.assign({ type: "square", f: n, dur, duty: 0.25, a: 0.002, r: 0.015, vol: 0.5 }, o || {}));
  const tri = (n, dur, o) =>
    osc(Object.assign({ type: "tri", f: n, dur, a: 0.003, r: 0.02, vol: 0.5 }, o || {}));

  function chipKick(vol) {
    return osc({ type: "square", f: 140, f2: 38, glide: 0.06, dur: 0.12, d: 0.07, vol: vol == null ? 0.6 : vol });
  }
  function chipNoise(f, dur, vol, seed) {
    return osc({ type: "cnoise", f, dur, d: dur / 3, vol, seed: seed || 3, r: 0.005 });
  }

  function marimba(n, dur, vol) {
    const f = hz(n);
    const D = dur || 0.8;
    const dec = Math.min(0.55, Math.max(0.12, 0.3 * Math.sqrt(523 / f)));
    const v = vol == null ? 0.6 : vol;
    return sum([
      osc({ f, dur: D, a: 0.002, d: dec, vol: v }),
      osc({ f: f * 3.93, dur: Math.min(D, 0.2), a: 0.001, d: 0.025, vol: v * 0.35 }),
      filt(osc({ type: "noise", dur: 0.008, a: 0.0005, d: 0.002, vol: v * 0.3, seed: 9 }), "lowpass", 3000),
    ]);
  }
  function bell(n, dur, vol) {
    return fm({ f: n, ratio: 3.5, index: 2.2, idec: 0.25, dur: dur || 1.6, a: 0.002, d: (dur || 1.6) / 3, vol: vol == null ? 0.5 : vol });
  }
  function glock(n, dur, vol) {
    const f = hz(n);
    const D = dur || 1;
    const v = vol == null ? 0.4 : vol;
    return sum([
      osc({ f, dur: D, a: 0.001, d: D / 2.5, vol: v }),
      osc({ f: f * 2.76, dur: D, a: 0.001, d: 0.12, vol: v * 0.4 }),
      osc({ f: f * 5.4, dur: Math.min(D, 0.3), a: 0.001, d: 0.05, vol: v * 0.2 }),
    ]);
  }
  function ep(n, dur, vol) {
    return fm({ f: n, ratio: 1, index: 1.3, idec: 0.45, ratio2: 14, index2: 0.35, idec2: 0.03, dur, a: 0.004, d: 1.1, s: 0.15, r: 0.08, vol: vol == null ? 0.3 : vol });
  }
  function wood(f, vol, seed) {
    return sum([
      filt(osc({ type: "noise", dur: 0.06, a: 0.0005, d: 0.012, vol: (vol || 0.6) * 2.5, seed: seed || 5 }), "bandpass", f, 7),
      osc({ f, dur: 0.06, a: 0.0005, d: 0.014, vol: (vol || 0.6) * 0.5 }),
    ]);
  }
  function softPad(notes, dur, vol, attack) {
    return filt(
      sum(notes.map((n, i) => osc({ type: "tri", f: n, dur, det: [-6, 6], a: attack || 0.5, r: 0.5, vol: vol || 0.12, seed: 11 + i }))),
      "lowpass",
      1500,
    );
  }
  function kick(vol, dec, f0) {
    return sum([
      osc({ f: f0 || 150, f2: 42, glide: 0.07, dur: (dec || 0.3) + 0.1, a: 0.001, d: dec || 0.3, vol: vol == null ? 0.9 : vol }),
      filt(osc({ type: "noise", dur: 0.01, a: 0.0005, d: 0.003, vol: 0.3, seed: 4 }), "lowpass", 4000),
    ]);
  }
  function snare(vol, seed) {
    const v = vol == null ? 0.5 : vol;
    return sum([
      filt(osc({ type: "noise", dur: 0.25, a: 0.001, d: 0.07, vol: v * 1.6, seed: seed || 6 }), "bandpass", 1900, 0.7),
      osc({ type: "tri", f: 190, dur: 0.12, a: 0.001, d: 0.04, vol: v * 0.6 }),
    ]);
  }
  function hat(vol, open, seed) {
    return filt(osc({ type: "noise", dur: open ? 0.3 : 0.08, a: 0.001, d: open ? 0.12 : 0.022, vol: vol == null ? 0.3 : vol, seed: seed || 8 }), "highpass", 7500);
  }
  function shaker(vol, seed) {
    return filt(osc({ type: "noise", dur: 0.09, a: 0.012, d: 0.03, vol: vol == null ? 0.2 : vol, seed: seed || 12 }), "bandpass", 6500, 1.2);
  }
  function pluck(n, dur, vol, bright) {
    const b = bright == null ? 3000 : bright;
    return filt(osc({ type: "saw", f: n, dur, det: [-8, 8], a: 0.002, d: dur / 2.5, vol: vol == null ? 0.3 : vol, seed: 21 }), "lowpass", (t) => 350 + b * Math.exp(-t / 0.08), 1.2);
  }
  function supersaw(n, dur, o) {
    const p = o || {};
    return filt(
      osc({ type: "saw", f: n, f2: p.f2, glide: p.glide, dur, det: p.det || [-16, -7, 0, 7, 16], a: p.a == null ? 0.01 : p.a, d: p.d, s: p.s, r: p.r == null ? 0.08 : p.r, vol: p.vol == null ? 0.25 : p.vol, vib: p.vib, vibRate: p.vibRate, vibDelay: p.vibDelay, seed: p.seed || 31 }),
      "lowpass",
      p.cut || 2500,
      p.q || 0.9,
    );
  }
  function riser(dur, vol, seed) {
    return filt(osc({ type: "noise", dur, a: dur * 0.9, r: 0.02, vol: vol == null ? 0.4 : vol, seed: seed || 41 }), "bandpass", (t) => 300 * Math.pow(30, t / dur), 2);
  }
  function impact(vol) {
    const v = vol == null ? 1 : vol;
    return sum([
      kick(v, 0.55, 120),
      filt(osc({ type: "noise", dur: 0.6, a: 0.001, d: 0.18, vol: v * 0.5, seed: 43 }), "lowpass", 1500),
    ]);
  }
  const chordOf = (notes, fn) => sum(notes.map(fn));

  // ---------- melodies ----------
  /** "A4:1 C5:.5 r:1" → [[beat, note, beats]] (one bar or more) */
  function phrase(str, startBeat) {
    const out = [];
    let b = startBeat || 0;
    for (const tok of str.trim().split(/\s+/)) {
      const [n, l] = tok.split(":");
      const beats = parseFloat(l);
      if (n !== "r") out.push([b, n, beats]);
      b += beats;
    }
    return out;
  }
  const CH = {
    Am: ["A", "C", "E"], F: ["F", "A", "C"], C: ["C", "E", "G"], G: ["G", "B", "D"],
    Em: ["E", "G", "B"], E: ["E", "G#", "B"], Dm: ["D", "F", "A"],
    Fmaj7: ["F", "A", "C", "E"], Em7: ["E", "G", "B", "D"], Dm7: ["D", "F", "A", "C"],
    Cmaj7: ["C", "E", "G", "B"], Am7: ["A", "C", "E", "G"], G7: ["G", "B", "D", "F"],
  };
  /** Pitch classes stacked upwards from the first one at octave oct */
  function voice(pcs, oct) {
    const out = [];
    let prev = -1;
    for (const pc of pcs) {
      let m = midi(pc + oct);
      while (m <= prev) m += 12;
      out.push(m);
      prev = m;
    }
    return out;
  }
  /** Loop: what rings past the end comes back in at the start */
  function loopFold(x, sec) {
    const L = len(sec);
    const out = new Float32Array(L);
    for (let i = 0; i < x.length; i++) out[i % L] += x[i];
    return out;
  }

  // =====================================================================
  // ARCADE: pulse waves, chip noise, quick arpeggios
  // =====================================================================
  const arcade = {
    hit() {
      const m = mix(0.5);
      ["C6", "E6", "G6"].forEach((n, i) => put(m, sq(n, 0.05), i * 0.045));
      put(m, sq("C7", 0.25, { d: 0.07, s: 0 }), 0.135);
      put(m, tri("C5", 0.2, { d: 0.07, vol: 0.5 }), 0);
      return finish(echo(m, 0.09, 0.25, 0.3, 0.3), 0.85);
    },
    shuffle() {
      const m = mix(0.4);
      put(m, osc({ type: "square", f: 900, f2: 260, glide: 0.13, dur: 0.13, duty: 0.5, vol: 0.25, r: 0.01 }), 0);
      put(m, osc({ type: "square", f: 300, f2: 1100, glide: 0.12, dur: 0.12, duty: 0.5, vol: 0.22, r: 0.01 }), 0.13);
      for (let i = 0; i < 6; i++) put(m, chipNoise(4000 + i * 900, 0.03, 0.35, 50 + i), i * 0.045);
      return finish(m, 0.8);
    },
    goal() {
      const m = mix(2);
      ["C5", "E5", "G5", "C6", "E6", "G6"].forEach((n, i) => put(m, sq(n, 0.07, { vol: 0.4 }), i * 0.055));
      const at = 0.33;
      [["C6", 0.125], ["E6", 0.25], ["G6", 0.5]].forEach(([n, d]) =>
        put(m, sq(n, 1.2, { duty: d, d: 0.5, s: 0, vol: 0.25, vib: 0.006, vibDelay: 0.2 }), at));
      put(m, tri("C4", 1, { d: 0.4, vol: 0.6 }), at);
      put(m, chipNoise(7000, 0.3, 0.25), at);
      return finish(echo(m, 0.12, 0.3, 0.25, 0.6));
    },
    reveal() {
      const m = mix(2);
      put(m, osc({ type: "square", f: 220, f2: 1760, glide: 0.7, dur: 0.75, duty: 0.5, vol: 0.16, trem: 0.6, tremRate: 18, r: 0.05 }), 0);
      const R = rng(77);
      const pent = ["C6", "D6", "E6", "G6", "A6", "C7", "D7", "E7"];
      for (let i = 0; i < 12; i++) {
        const k = Math.min(7, Math.floor((i / 12) * 6 + R() * 3));
        put(m, sq(pent[k], 0.06, { duty: 0.125, vol: 0.25 }), 0.35 + i * 0.065);
      }
      put(m, sq("C7", 0.45, { duty: 0.25, d: 0.15, s: 0, vol: 0.3 }), 1.15);
      put(m, sq("G6", 0.45, { duty: 0.5, d: 0.15, s: 0, vol: 0.15 }), 1.15);
      return finish(echo(m, 0.1, 0.35, 0.3, 0.6));
    },
    end() {
      const m = mix(3.9);
      [0, 0.5, 1, 1.5, 2, 2.25, 2.5, 2.75].forEach((t, i) =>
        put(m, sq(i % 2 ? "B5" : "E6", 0.06, { duty: 0.5, d: 0.025, s: 0, vol: 0.4 }), t));
      put(m, osc({ type: "square", f: 110, dur: 0.75, duty: 0.5, a: 0.004, d: 0.5, s: 0.3, r: 0.1, vol: 0.32 }), 3);
      put(m, osc({ type: "square", f: 116.5, dur: 0.75, duty: 0.5, a: 0.004, d: 0.5, s: 0.3, r: 0.1, vol: 0.32 }), 3);
      put(m, chipNoise(1500, 0.25, 0.3), 3);
      return finish(m, 0.85);
    },
    gameover() {
      const m = mix(2.8);
      ["E5", "C5", "A4"].forEach((n, i) => put(m, sq(n, 0.17, { duty: 0.5, vol: 0.32 }), i * 0.18));
      put(m, sq("G#4", 1.7, { duty: 0.5, f2: "E4", glide: 1.3, vib: 0.02, vibRate: 5, vibDelay: 0.3, r: 0.4, vol: 0.32 }), 0.54);
      put(m, tri("A3", 0.52, { vol: 0.5 }), 0);
      put(m, tri("E3", 1.7, { r: 0.4, vol: 0.5 }), 0.54);
      return finish(echo(m, 0.14, 0.2, 0.2, 0.4));
    },
    win() {
      const m = mix(3.6);
      const lead = [[0, "G5", 0.12], [0.13, "C6", 0.12], [0.26, "E6", 0.12], [0.39, "G6", 0.36], [0.78, "E6", 0.12], [0.91, "G6", 0.7]];
      lead.forEach(([t, n, d]) => put(m, sq(n, d, { vol: 0.35, vib: d > 0.3 ? 0.008 : 0, vibDelay: 0.15 }), t));
      put(m, sq("E6", 0.36, { duty: 0.125, vol: 0.15 }), 0.39);
      put(m, sq("C6", 0.7, { duty: 0.125, vol: 0.15 }), 0.91);
      [[1.7, ["F5", "A5", "C6"]], [1.9, ["G5", "B5", "D6"]]].forEach(([t, ns]) =>
        ns.forEach((n) => put(m, sq(n, 0.15, { duty: 0.5, vol: 0.2 }), t)));
      ["C6", "E6", "G6", "C7"].forEach((n, i) =>
        put(m, sq(n, 1.3, { duty: [0.5, 0.25, 0.25, 0.125][i], d: 0.8, s: 0, vol: 0.2, vib: 0.007, vibDelay: 0.25 }), 2.1));
      [[0, "C4", 0.38], [0.39, "G3", 0.38], [0.91, "C4", 0.7], [1.7, "F3", 0.18], [1.9, "G3", 0.18], [2.1, "C3", 1.1]].forEach(([t, n, d]) =>
        put(m, tri(n, d, { vol: 0.55 }), t));
      for (let i = 0; i < 8; i++) put(m, chipNoise(2500, 0.05, 0.1 + i * 0.03, 60 + i), 1.7 + i * 0.05);
      put(m, chipNoise(6000, 0.6, 0.3, 70), 2.1);
      return finish(echo(m, 0.1, 0.2, 0.2, 0.5));
    },
    countdown() {
      const m = mix(4);
      for (let i = 0; i < 3; i++) {
        put(m, sq("A5", 0.15, { duty: 0.5, d: 0.08, s: 0.2, vol: 0.4 }), i);
        put(m, tri("A4", 0.15, { d: 0.08, vol: 0.4 }), i);
      }
      ["A5", "C#6", "E6"].forEach((n, i) => put(m, sq(n, 0.05, { vol: 0.35 }), 3 + i * 0.04));
      put(m, sq("A6", 0.75, { d: 0.35, s: 0.1, vol: 0.35, vib: 0.008, vibDelay: 0.15 }), 3.12);
      put(m, sq("E6", 0.75, { duty: 0.125, d: 0.35, s: 0.1, vol: 0.15 }), 3.12);
      put(m, tri("A4", 0.6, { vol: 0.5 }), 3);
      put(m, chipNoise(6000, 0.4, 0.25), 3);
      return finish(m, 0.85);
    },
    music() {
      const bpm = 132, beat = 60 / bpm, bars = 16, total = bars * 4 * beat;
      const chords = ["Am", "F", "C", "G", "Am", "F", "C", "G", "F", "G", "Em", "Am", "F", "G", "Am", "E"];
      const mel = [
        "A4:1 C5:.5 E5:.5 D5:1 C5:1", "A4:1.5 C5:.5 F5:1 E5:1", "G4:1 C5:.5 E5:.5 G5:1.5 E5:.5", "D5:2 B4:1 G4:1",
        "A4:1 C5:1 E5:1 A5:1", "G5:.5 F5:.5 E5:1 C5:1 A4:1", "E5:1 G5:1 C6:1 B5:.5 A5:.5", "G5:3 r:1",
        "F5:1.5 E5:.5 C5:1 A4:1", "G5:1.5 F5:.5 D5:1 B4:1", "E5:1 G5:1 B5:1 G5:1", "A5:2 E5:1 C5:1",
        "C6:1 A5:1 F5:1 A5:1", "B5:1 G5:1 D5:1 G5:1", "A5:1 E5:.5 C5:.5 A4:1 C5:1", "B4:2 G#4:1 E4:1",
      ];
      const m = mix(total + 1);
      const lead = mix(total + 1);
      chords.forEach((c, bar) => {
        const b0 = bar * 4;
        const [r] = voice(CH[c], 2);
        for (let e = 0; e < 8; e++) put(m, tri(mtof(e % 2 ? r + 12 : r), beat * 0.45, { vol: 0.42 }), (b0 + e * 0.5) * beat);
        if (bar >= 4) {
          const tones = voice(CH[c], 5);
          const pat = [0, 1, 2, 1];
          for (let s = 0; s < 16; s++) put(m, sq(mtof(tones[pat[s % 4]]), beat * 0.2, { duty: 0.125, vol: 0.07 }), (b0 + s * 0.25) * beat);
        }
        phrase(mel[bar], b0).forEach(([b, n, l]) =>
          put(lead, sq(n, l * beat * 0.92, { vol: 0.2, vib: l >= 1.5 ? 0.006 : 0, vibDelay: 0.2 }), b * beat));
        [0, 2].concat(bar % 2 ? [2.5] : []).forEach((k) => put(m, chipKick(0.45), (b0 + k) * beat));
        [1, 3].forEach((k) => put(m, chipNoise(3200, 0.09, 0.22, 80 + bar), (b0 + k) * beat));
        for (let h = 0; h < 8; h++) put(m, chipNoise(9500, 0.025, 0.08, 90 + h), (b0 + h * 0.5) * beat);
      });
      put(m, echo(lead, beat * 0.75, 0.2, 0.18, 0), 0);
      return finish(loopFold(m, total), 0.8, true);
    },
  };

  // =====================================================================
  // CARAMELO: marimba, bells, wood, soft electric piano
  // =====================================================================
  const caramelo = {
    hit() {
      const m = mix(0.8);
      put(m, marimba("E6", 0.5, 0.6), 0);
      put(m, marimba("B6", 0.6, 0.6), 0.07);
      put(m, glock("B6", 0.6, 0.18), 0.07);
      return finish(verb(m, { wet: 0.16, tail: 0.6 }), 0.85);
    },
    shuffle() {
      const m = mix(0.45);
      const R = rng(7);
      [0, 0.045, 0.1, 0.15, 0.21, 0.28].forEach((t, i) =>
        put(m, wood(1400 + R() * 1200, 0.9 - i * 0.07, 100 + i), t + R() * 0.012));
      return finish(verb(m, { wet: 0.08, tail: 0.2, room: 0.5 }), 0.8);
    },
    goal() {
      const m = mix(2.4);
      ["C5", "E5", "G5", "C6", "E6", "G6"].forEach((n, i) => put(m, marimba(n, 0.6, 0.5), i * 0.065));
      const at = 0.42;
      ["C6", "E6", "G6"].forEach((n) => put(m, bell(n, 2, 0.22), at));
      put(m, glock("C7", 1.2, 0.3), at);
      put(m, glock("G7", 0.8, 0.15), at + 0.18);
      put(m, glock("E7", 0.8, 0.12), at + 0.3);
      ["C4", "E4", "G4"].forEach((n) => put(m, ep(n, 1.6, 0.22), at));
      return finish(verb(m, { wet: 0.25, tail: 1.2 }));
    },
    reveal() {
      const m = mix(2.2);
      put(m, softPad(["C5", "E5", "G5", "A5"], 1.7, 0.12, 0.6), 0);
      ["C5", "D5", "E5", "G5", "A5", "C6", "D6", "E6", "G6", "A6"].forEach((n, i) => put(m, glock(n, 0.6, 0.28), i * 0.055));
      put(m, glock("C7", 1.3, 0.35), 0.6);
      put(m, bell("C6", 1.4, 0.2), 0.6);
      return finish(verb(m, { wet: 0.3, tail: 1.3 }));
    },
    end() {
      const m = mix(4.6);
      [0, 0.5, 1, 1.5, 2, 2.25, 2.5, 2.75].forEach((t, i) => put(m, wood(i % 2 ? 1500 : 2200, 0.8, 120 + i), t));
      put(m, fm({ f: "C4", ratio: 1.4, index: 3, idec: 0.8, dur: 1.6, a: 0.003, d: 0.8, vol: 0.5 }), 3);
      ["C3", "G3", "C4"].forEach((n) => put(m, marimba(n, 1, 0.45), 3));
      return finish(verb(m, { wet: 0.22, tail: 1 }));
    },
    gameover() {
      const m = mix(3.4);
      ["E5", "D5", "C5", "A4"].forEach((n, i) => put(m, marimba(n, 0.7, 0.5), i * 0.22));
      ["A3", "C4", "E4", "G4"].forEach((n) => put(m, ep(n, 2.2, 0.22), 0.95));
      put(m, marimba("A3", 1.2, 0.5), 0.95);
      put(m, glock("E5", 1, 0.08), 0.95);
      return finish(verb(m, { wet: 0.3, tail: 1.4 }));
    },
    win() {
      const m = mix(3.8);
      const mel = [[0, "C5"], [0.14, "E5"], [0.28, "G5"], [0.42, "C6"], [0.7, "A5"], [0.84, "B5"], [0.98, "C6"], [1.12, "D6"]];
      mel.forEach(([t, n]) => put(m, marimba(n, 0.5, 0.5), t));
      put(m, marimba("E6", 1.2, 0.55), 1.4);
      [[0, ["C4", "E4", "G4"], 0.7], [0.7, ["F3", "A3", "C4", "E4"], 0.42], [1.12, ["G3", "B3", "D4"], 0.28], [1.4, ["C4", "E4", "G4", "C5"], 2]].forEach(([t, ns, d]) =>
        ns.forEach((n) => put(m, ep(n, d, 0.15), t)));
      [[0, "C3", 0.7], [0.7, "F2", 0.42], [1.12, "G2", 0.28], [1.4, "C3", 1.6]].forEach(([t, n, d]) =>
        put(m, osc({ type: "tri", f: n, dur: d, a: 0.005, d: 0.5, s: 0.4, vol: 0.4 }), t));
      for (let i = 0; i < 10; i++) put(m, shaker(i % 2 ? 0.1 : 0.16, 130 + i), i * 0.14);
      put(m, bell("C7", 1.6, 0.2), 1.4);
      [["G6", 1.5], ["C7", 1.6], ["E7", 1.7]].forEach(([n, t]) => put(m, glock(n, 0.8, 0.15), t));
      return finish(verb(m, { wet: 0.22, tail: 1.3 }));
    },
    countdown() {
      const m = mix(4.4);
      for (let i = 0; i < 3; i++) {
        put(m, wood(1800, 0.7, 140 + i), i);
        put(m, marimba("A5", 0.5, 0.5), i);
      }
      ["C6", "E6", "G6", "C7"].forEach((n, i) => put(m, marimba(n, 0.5, 0.45), 3 + i * 0.03));
      ["C6", "E6", "G6"].forEach((n) => put(m, bell(n, 1.2, 0.2), 3.1));
      put(m, glock("C7", 1, 0.2), 3.1);
      return finish(verb(m, { wet: 0.2, tail: 1 }));
    },
    music() {
      const bpm = 92, beat = 60 / bpm, bars = 16, total = bars * 4 * beat;
      const chords = ["Fmaj7", "Em7", "Dm7", "Cmaj7", "Fmaj7", "Em7", "Dm7", "Cmaj7", "Am7", "Dm7", "G7", "Cmaj7", "Fmaj7", "Em7", "Dm7", "G7"];
      const mel = [
        null, null, null, null,
        "r:.5 C6:.5 A5:.5 G5:.5 A5:2", "r:.5 B5:.5 G5:.5 E5:.5 G5:2", "r:.5 A5:.5 F5:.5 D5:.5 E5:1 F5:1", "E5:1.5 D5:.5 C5:2",
        "r:.5 E5:.5 G5:.5 A5:.5 C6:1.5 A5:.5", "D6:1 C6:.5 A5:.5 F5:2", "G5:.5 A5:.5 B5:.5 D6:.5 F6:1 D6:1", "E6:3 r:1",
        "r:.5 C6:.5 A5:.5 G5:.5 A5:1 C6:1", "B5:1 G5:.5 E5:.5 G5:2", "F5:.5 A5:.5 C6:.5 A5:.5 D6:1 C6:1", "B5:2 D6:1 r:1",
      ];
      const m = mix(total + 2);
      chords.forEach((c, bar) => {
        const b0 = bar * 4;
        const pcs = CH[c];
        const up = voice(pcs.slice(1), 4);
        [[0, 1.4], [2.5, 1.4]].forEach(([k, l]) => up.forEach((n) => put(m, ep(mtof(n), l * beat, 0.11), (b0 + k) * beat)));
        const [root] = voice(pcs, 2);
        const fifth = voice(pcs, 2)[2];
        put(m, osc({ type: "tri", f: mtof(root), dur: beat * 2, a: 0.01, d: 0.6, s: 0.4, vol: 0.4 }), b0 * beat);
        put(m, osc({ type: "tri", f: mtof(fifth), dur: beat, a: 0.01, d: 0.4, s: 0.4, vol: 0.32 }), (b0 + 2.5) * beat);
        if (mel[bar]) phrase(mel[bar], b0).forEach(([b, n, l]) => put(m, marimba(n, Math.max(0.5, l * beat), 0.3), b * beat));
        [0, 2.5].forEach((k) => put(m, kick(0.45, 0.2, 110), (b0 + k) * beat));
        [1, 3].forEach((k) => put(m, filt(snare(0.22, 150 + bar), "lowpass", 3500), (b0 + k) * beat));
        for (let h = 0; h < 8; h++) put(m, shaker(h % 2 ? 0.06 : 0.09, 160 + h), (b0 + h * 0.5 + (h % 2 ? 0.08 : 0)) * beat);
      });
      return finish(loopFold(verb(m, { wet: 0.14, tail: 2 }), total), 0.8, true);
    },
  };

  // =====================================================================
  // NEÓN: synthwave saws, filter sweeps, echoes and reverb
  // =====================================================================
  const neon = {
    hit() {
      const m = mix(0.5);
      ["E5", "B5", "E6"].forEach((n) => put(m, pluck(n, 0.35, 0.28, 5000), 0));
      put(m, osc({ f: "B6", dur: 0.2, a: 0.002, d: 0.05, vol: 0.2 }), 0.02);
      return finish(verb(echo(m, 0.14, 0.35, 0.35, 0.5), { wet: 0.1, tail: 0.4 }), 0.85);
    },
    shuffle() {
      const m = mix(0.42);
      put(m, filt(osc({ type: "noise", dur: 0.38, a: 0.12, d: 0.15, vol: 0.9, seed: 200 }), "bandpass", (t) => (t < 0.18 ? 300 * Math.pow(12, t / 0.18) : 3600 * Math.pow(0.25, (t - 0.18) / 0.2)), 1.5), 0);
      return finish(verb(m, { wet: 0.1, tail: 0.3 }), 0.75);
    },
    goal() {
      const m = mix(2.4);
      const at = 0.35;
      put(m, riser(at, 0.4), 0);
      put(m, impact(0.8), at);
      ["A4", "C#5", "E5", "A5"].forEach((n, i) => put(m, supersaw(n, 1.6, { a: 0.005, d: 0.7, s: 0.3, vol: 0.22, cut: (t) => 800 + 6000 * Math.exp(-t / 0.4), seed: 210 + i }), at));
      ["A5", "C#6", "E6", "A6"].forEach((n, i) => put(m, pluck(n, 0.3, 0.18, 4000), at + 0.08 + i * 0.08));
      return finish(verb(echo(m, 0.2, 0.3, 0.25, 0.6), { wet: 0.25, tail: 1.2 }));
    },
    reveal() {
      const m = mix(2.3);
      ["D5", "F#5", "A5", "C#6"].forEach((n, i) => put(m, supersaw(n, 1.3, { a: 0.9, r: 0.4, vol: 0.22, cut: (t) => 300 + 5000 * Math.pow(Math.min(1, t / 1), 2), seed: 220 + i }), 0));
      put(m, riser(0.9, 0.25), 0);
      [["A6", 0.9], ["E7", 1.0], ["C#7", 1.1], ["A7", 1.2]].forEach(([n, t]) => put(m, pluck(n, 0.25, 0.14, 6000), t));
      put(m, osc({ f: "A6", dur: 1, a: 0.002, d: 0.3, vol: 0.15 }), 0.9);
      return finish(verb(echo(m, 0.16, 0.4, 0.3, 0.6), { wet: 0.3, tail: 1.2 }));
    },
    end() {
      const m = mix(4.4);
      for (let i = 0; i < 3; i++) {
        put(m, kick(0.8, 0.25, 90), i);
        put(m, kick(0.5, 0.2, 80), i + 0.18);
      }
      put(m, supersaw("A2", 3, { a: 0.5, r: 0.05, vol: 0.12, cut: (t) => 200 + 1800 * (t / 3) }), 0);
      put(m, riser(3, 0.2), 0);
      put(m, impact(1), 3);
      put(m, supersaw("A3", 0.9, { f2: "A1", glide: 0.8, a: 0.003, d: 0.4, vol: 0.25, cut: 1200 }), 3);
      return finish(verb(m, { wet: 0.2, tail: 1 }));
    },
    gameover() {
      const m = mix(3);
      ["A3", "C4", "E4", "A4"].forEach((n, i) =>
        put(m, supersaw(n, 2.2, { f2: mtof(midi(n)) * 0.25, glide: 1.6, a: 0.005, r: 0.5, vol: 0.22, cut: (t) => 200 + 4000 * Math.exp(-t / 0.6), seed: 230 + i }), 0));
      put(m, osc({ f: "A2", f2: "A0", glide: 1.6, dur: 2, a: 0.005, r: 0.5, vol: 0.5 }), 0);
      put(m, kick(0.7, 0.4, 100), 0);
      return finish(verb(m, { wet: 0.3, tail: 1.5 }));
    },
    win() {
      const m = mix(3.8);
      const brass = (n, d, slow, seed) => supersaw(n, d, { a: 0.02, d: slow ? 1.2 : 0, s: slow ? 0.5 : 1, vol: 0.2, cut: (t) => 500 + 5000 * Math.exp(-t / (slow ? 0.6 : 0.15)), vib: slow ? 0.004 : 0, vibDelay: 0.4, seed });
      [[0, ["F4", "A4", "C5"], 0.25], [0.3, ["G4", "B4", "D5"], 0.25], [0.6, ["A4", "C#5", "E5", "A5"], 2.2]].forEach(([t, ns, d], k) =>
        ns.forEach((n, i) => put(m, brass(n, d, k === 2, 240 + k * 4 + i), t)));
      [[0, "F2", 0.28], [0.3, "G2", 0.28], [0.6, "A2", 2]].forEach(([t, n, d]) => put(m, osc({ f: n, dur: d, a: 0.005, d: 0.8, s: 0.4, vol: 0.45 }), t));
      [0, 0.3, 0.6].forEach((t) => put(m, kick(0.8, 0.3), t));
      put(m, verb(snare(0.5, 250), { wet: 0.6, tail: 1.2, room: 0.9 }), 0.6);
      ["A5", "C#6", "E6", "A6", "C#7"].forEach((n, i) => put(m, pluck(n, 0.25, 0.14, 5000), 0.7 + i * 0.1));
      return finish(verb(echo(m, 0.2, 0.3, 0.2, 0.6), { wet: 0.25, tail: 1.2 }));
    },
    countdown() {
      const m = mix(4.4);
      ["A4", "C#5", "E5"].forEach((n, i) => {
        put(m, kick(0.7, 0.2, 110), i);
        put(m, pluck(n, 0.3, 0.3, 3500), i);
      });
      put(m, riser(0.8, 0.3), 2.2);
      put(m, impact(1), 3);
      ["A4", "C#5", "E5", "A5"].forEach((n, i) => put(m, supersaw(n, 1, { a: 0.005, d: 0.5, s: 0.2, vol: 0.2, cut: (t) => 800 + 5000 * Math.exp(-t / 0.3), seed: 260 + i }), 3));
      put(m, pluck("A6", 0.4, 0.15, 5000), 3.05);
      return finish(verb(echo(m, 0.25, 0.25, 0.2, 0.5), { wet: 0.2, tail: 1 }));
    },
    music() {
      const bpm = 104, beat = 60 / bpm, bars = 16, total = bars * 4 * beat;
      const chords = ["Am", "F", "C", "G", "Am", "F", "C", "G", "F", "G", "Em", "Am", "F", "G", "Am", "G"];
      const mel = ["A5:2 C6:1 A5:1", "B5:2 D6:1 B5:1", "G5:1.5 B5:.5 E6:2", "C6:3 r:1", "A5:1 C6:1 F6:1 E6:1", "D6:2 B5:1 G5:1", "A5:1.5 C6:.5 E6:2", "D6:2 B5:2"];
      const m = mix(total + 2);
      const arp = mix(total + 2);
      const lead = mix(total + 2);
      const sn = mix(total + 2);
      chords.forEach((c, bar) => {
        const b0 = bar * 4;
        const pcs = CH[c];
        voice(pcs, 4).forEach((n, i) => put(m, supersaw(mtof(n), 4 * beat, { a: 0.3, r: 0.3, vol: 0.06, cut: 1400, seed: 300 + i }), b0 * beat));
        const [r] = voice(pcs, 2);
        for (let e = 0; e < 8; e++) put(m, pluck(mtof(e % 2 ? r + 12 : r), beat * 0.45, 0.3, 700), (b0 + e * 0.5) * beat);
        if (bar >= 4) {
          const t = voice(pcs, 5);
          const tones = [t[0], t[1], t[2], t[0] + 12];
          for (let s = 0; s < 16; s++) put(arp, pluck(mtof(tones[s % 4]), beat * 0.22, 0.1, 2500), (b0 + s * 0.25) * beat);
        }
        if (bar >= 8) phrase(mel[bar - 8], b0).forEach(([b, n, l]) =>
          put(lead, supersaw(n, l * beat * 0.95, { det: [-8, 0, 8], a: 0.02, r: 0.1, vol: 0.13, cut: 3000, vib: 0.005, vibDelay: 0.25 }), b * beat));
        [0, 2].concat(bar % 2 ? [2.5] : []).forEach((k) => put(m, kick(0.6, 0.25), (b0 + k) * beat));
        [1, 3].forEach((k) => put(sn, snare(0.35, 310 + bar), (b0 + k) * beat));
        for (let h = 0; h < 8; h++) put(m, hat(h % 2 ? 0.12 : 0.07, false, 320 + h), (b0 + h * 0.5) * beat);
      });
      put(m, echo(arp, beat * 0.75, 0.3, 0.3, 0), 0);
      put(m, echo(lead, beat * 0.75, 0.25, 0.2, 0), 0);
      put(m, verb(sn, { wet: 0.5, tail: 1, room: 0.88 }), 0);
      return finish(loopFold(verb(m, { wet: 0.12, tail: 2 }), total), 0.8, true);
    },
  };

  // =====================================================================
  // CARAMELO, more: other shuffles and songs, and the sounds of the modes
  // =====================================================================
  CH.Bb = ["Bb", "D", "F"];
  CH.Bm = ["B", "D", "F#"];
  CH.D = ["D", "F#", "A"];

  /** Plucked string (Karplus-Strong): ukulele / guitar */
  function ks(n, dur, vol, damp, seed) {
    const f = hz(n);
    const N = Math.max(2, Math.round(SR / f));
    const L = len(dur);
    const y = new Float32Array(L);
    const R = rng(seed || 400);
    let prev = 0;
    for (let i = 0; i < Math.min(N, L); i++) {
      prev = prev * 0.5 + (R() * 2 - 1) * 0.5; // softer pick
      y[i] = prev;
    }
    const d = damp == null ? 0.996 : damp;
    for (let i = N; i < L; i++) y[i] = d * 0.5 * (y[i - N] + y[i - N - 1 < 0 ? 0 : i - N - 1]);
    const v = vol == null ? 0.4 : vol;
    const fade = len(0.03);
    for (let i = 0; i < L; i++) y[i] *= v * (i > L - fade ? (L - i) / fade : 1);
    return y;
  }
  function kalimba(n, dur, vol) {
    const f = hz(n);
    const v = vol == null ? 0.4 : vol;
    return sum([
      osc({ f, dur: dur || 0.9, a: 0.001, d: 0.35, vol: v }),
      osc({ f: f * 5.9, dur: 0.1, a: 0.001, d: 0.012, vol: v * 0.25 }),
      osc({ f: f * 2, dur: 0.3, a: 0.001, d: 0.06, vol: v * 0.15 }),
    ]);
  }
  function toy(n, dur, vol) {
    return fm({ f: n, ratio: 4, index: 1.1, idec: 0.06, dur: dur || 0.6, a: 0.001, d: 0.25, vol: vol == null ? 0.35 : vol });
  }
  function whistle(n, dur, vol) {
    const f = hz(n);
    return sum([
      osc({ f, dur, a: 0.03, r: 0.06, vol: vol == null ? 0.3 : vol, vib: 0.012, vibRate: 5.5, vibDelay: 0.12 }),
      osc({ f: f * 2, dur, a: 0.03, r: 0.06, vol: (vol == null ? 0.3 : vol) * 0.08, vib: 0.012, vibRate: 5.5, vibDelay: 0.12 }),
    ]);
  }
  function clap(vol, seed) {
    const m = mix(0.25);
    const v = vol == null ? 0.4 : vol;
    [0, 0.011, 0.023].forEach((t, i) =>
      put(m, filt(osc({ type: "noise", dur: i === 2 ? 0.2 : 0.02, a: 0.0005, d: i === 2 ? 0.06 : 0.006, vol: v * 2, seed: (seed || 500) + i }), "bandpass", 1300, 0.9), t));
    return m;
  }
  function snap(vol, seed) {
    return sum([
      filt(osc({ type: "noise", dur: 0.05, a: 0.0005, d: 0.01, vol: (vol || 0.3) * 2, seed: seed || 510 }), "bandpass", 2800, 2),
      osc({ f: 1800, dur: 0.03, a: 0.0005, d: 0.006, vol: (vol || 0.3) * 0.4 }),
    ]);
  }
  function tom(f, vol, seed) {
    return sum([
      osc({ f: f || 130, f2: (f || 130) * 0.65, glide: 0.15, dur: 0.5, a: 0.001, d: 0.2, vol: vol == null ? 0.7 : vol }),
      filt(osc({ type: "noise", dur: 0.05, a: 0.0005, d: 0.015, vol: 0.3, seed: seed || 520 }), "lowpass", 900),
    ]);
  }
  function pop(f0, f1, vol) {
    return osc({ f: f0 || 300, f2: f1 || 1100, glide: 0.05, dur: 0.09, a: 0.001, d: 0.035, vol: vol == null ? 0.5 : vol });
  }
  function gong(n, dur, vol) {
    return fm({ f: n, ratio: 1.4, index: 3, idec: 0.8, dur: dur || 2, a: 0.003, d: (dur || 2) / 2.5, vol: vol == null ? 0.5 : vol });
  }
  const pentaC = ["C5", "D5", "E5", "G5", "A5", "C6", "D6", "E6", "G6", "A6", "C7", "D7", "E7"];
  const swing = (b) => Math.floor(b) + (Math.abs((b % 1) - 0.5) < 1e-6 ? 0.62 : b % 1);

  Object.assign(caramelo, {
    // ---------- BARAJAR, other takes ----------
    shuffle2() { // marimba tiles rolling
      const m = mix(0.5);
      ["G6", "D6", "A6", "E6", "C7", "G6"].forEach((n, i) => put(m, marimba(n, 0.25, 0.5 - i * 0.04), i * 0.038));
      [0, 0.08, 0.16].forEach((t, i) => put(m, wood(1900 - i * 200, 0.35, 600 + i), t + 0.01));
      return finish(verb(m, { wet: 0.12, tail: 0.3 }), 0.8);
    },
    shuffle3() { // swish and two bubbles
      const m = mix(0.4);
      put(m, filt(osc({ type: "noise", dur: 0.2, a: 0.08, d: 0.06, vol: 0.5, seed: 610 }), "bandpass", (t) => 700 * Math.pow(5, t / 0.2), 1.2), 0);
      put(m, pop(350, 1000, 0.5), 0.14);
      put(m, pop(450, 1400, 0.45), 0.21);
      return finish(verb(m, { wet: 0.1, tail: 0.3 }), 0.8);
    },
    shuffle4() { // little bells trill
      const m = mix(0.45);
      for (let i = 0; i < 8; i++) put(m, glock(i % 2 ? "C7" : "E7", 0.3, 0.3 - i * 0.025), i * 0.032);
      put(m, shaker(0.25, 620), 0);
      put(m, shaker(0.18, 621), 0.12);
      return finish(verb(m, { wet: 0.12, tail: 0.3 }), 0.8);
    },

    // ---------- MÚSICA, lighter songs ----------
    music2() { // PASEO: whistle, oom-pah marimba, claps (F major, 112)
      const bpm = 112, beat = 60 / bpm, bars = 16, total = bars * 4 * beat;
      const chords = ["F", "C", "Dm", "Bb", "F", "C", "Bb", "C", "Dm", "Bb", "F", "C", "Bb", "C", "F", "C"];
      const mel = [
        "C5:1 F5:1 A5:1.5 G5:.5", "G5:1 E5:1 C5:2", "D5:1 F5:1 A5:1 D6:1", "C6:1.5 Bb5:.5 A5:1 F5:1",
        "A5:.5 G5:.5 F5:.5 G5:.5 A5:1 C6:1", "G5:2 r:1 C5:1", "D5:1 F5:1 Bb5:1 A5:.5 G5:.5", "E5:1 G5:1 C6:2",
        "A5:1 F5:.5 A5:.5 D6:2", "D6:.5 C6:.5 Bb5:.5 A5:.5 G5:1 F5:1", "A5:1 C6:1 F6:2", "E6:1 D6:.5 C6:.5 G5:2",
        "F5:.5 G5:.5 Bb5:1 D6:1 Bb5:1", "C6:1 Bb5:.5 A5:.5 G5:1 E5:1", "F5:1 A5:.5 C6:.5 F6:1 C6:1", "G5:2 E5:1 C5:1",
      ];
      const m = mix(total + 2);
      chords.forEach((c, bar) => {
        const b0 = bar * 4;
        const [r, , f5] = voice(CH[c], 2);
        [[0, r], [2, f5]].forEach(([k, n]) => put(m, marimba(mtof(n + 12), 0.4, 0.55), (b0 + k) * beat));
        [1, 3].forEach((k) => voice(CH[c], 4).forEach((n) => put(m, marimba(mtof(n), 0.25, 0.22), (b0 + k) * beat)));
        phrase(mel[bar], b0).forEach(([b, n, l]) => {
          put(m, whistle(n, l * beat * 0.9, 0.2), b * beat);
          if (bar >= 8) put(m, glock(mtof(midi(n) + 12), 0.4, 0.05), b * beat);
        });
        [0, 2].forEach((k) => put(m, kick(0.4, 0.15, 110), (b0 + k) * beat));
        [1, 3].forEach((k) => put(m, clap(0.25, 700 + bar * 2 + k), (b0 + k) * beat));
        for (let h = 0; h < 8; h++) put(m, shaker(h % 2 ? 0.05 : 0.08, 720 + h), (b0 + h * 0.5) * beat);
      });
      return finish(loopFold(verb(m, { wet: 0.12, tail: 2 }), total), 0.8, true);
    },
    music3() { // RECREO: ukulele strum, kalimba (C major, 120)
      const bpm = 120, beat = 60 / bpm, bars = 16, total = bars * 4 * beat;
      const chords = ["C", "G", "Am", "F", "C", "G", "F", "G", "Am", "F", "C", "G", "F", "G", "C", "C"];
      const mel = [
        null, null, null, null,
        "E5:.5 G5:.5 C6:1 G5:.5 E5:.5 G5:1", "D5:.5 G5:.5 B5:1 D6:1 B5:1", "C6:.5 A5:.5 F5:1 A5:.5 C6:.5 F6:1", "D6:1 B5:1 G5:2",
        "A5:.5 C6:.5 E6:1 C6:.5 A5:.5 E5:1", "F5:.5 A5:.5 C6:1 A5:1 F5:1", "E5:.5 G5:.5 C6:.5 E6:.5 G6:1 E6:1", "D6:1 B5:.5 G5:.5 D6:2",
        "A5:.5 C6:.5 F6:1 E6:.5 C6:.5 A5:1", "B5:.5 D6:.5 G6:1 F6:.5 D6:.5 B5:1", "C6:.5 E6:.5 G6:1 E6:.5 C6:.5 G5:1", "C6:2 r:2",
      ];
      const strum = [[0, 0.3, 1], [1, 0.22, 1], [1.5, 0.16, -1], [2.5, 0.16, -1], [3, 0.24, 1], [3.5, 0.16, -1]];
      const m = mix(total + 2);
      chords.forEach((c, bar) => {
        const b0 = bar * 4;
        const notes = voice(CH[c].concat([CH[c][0]]), 4);
        strum.forEach(([k, v, dir], j) => {
          const ns = dir > 0 ? notes : notes.slice().reverse();
          ns.forEach((n, i) => put(m, ks(mtof(n), beat * 1.2, v, 0.994, 800 + bar * 8 + j * 4 + i), (b0 + k) * beat + i * 0.012));
        });
        const [r, , f5] = voice(CH[c], 2);
        put(m, ks(mtof(r), beat * 1.8, 0.5, 0.997, 900 + bar), b0 * beat);
        put(m, ks(mtof(f5), beat * 1.8, 0.4, 0.997, 950 + bar), (b0 + 2) * beat);
        if (mel[bar]) phrase(mel[bar], b0).forEach(([b, n]) => put(m, kalimba(n, 0.8, 0.3), b * beat));
        [0, 2].forEach((k) => put(m, kick(0.4, 0.15, 110), (b0 + k) * beat));
        [1, 3].forEach((k) => put(m, wood(1100, 0.35, 960 + bar + k), (b0 + k) * beat));
        for (let h = 0; h < 16; h++) put(m, shaker(h % 4 === 2 ? 0.07 : 0.035, 980 + h), (b0 + h * 0.25) * beat);
      });
      return finish(loopFold(verb(m, { wet: 0.1, tail: 2 }), total), 0.8, true);
    },
    music4() { // CHICLE: toy piano, tuba-ish bass, finger snaps, swing (G major, 96)
      const bpm = 96, beat = 60 / bpm, bars = 16, total = bars * 4 * beat;
      const chords = ["G", "Em", "C", "D", "G", "Em", "C", "D", "C", "D", "Bm", "Em", "C", "D", "G", "G"];
      const mel = [
        "B4:.5 D5:.5 G5:1 F#5:.5 E5:.5 D5:1", "E5:.5 G5:.5 B5:1 A5:.5 G5:.5 E5:1", "C5:.5 E5:.5 G5:1 A5:.5 G5:.5 E5:1", "F#5:1 A5:1 D6:2",
        "B5:.5 A5:.5 G5:1 D5:1 G5:1", "G5:.5 F#5:.5 E5:1 B4:1 E5:1", "E5:.5 F#5:.5 G5:1 C6:1 B5:.5 A5:.5", "A5:3 r:1",
        "G5:1 E5:.5 G5:.5 C6:1 G5:1", "F#5:1 A5:.5 F#5:.5 D6:1 A5:1", "B5:1 F#5:.5 B5:.5 D6:1 B5:1", "E6:2 B5:1 G5:1",
        "E6:.5 D6:.5 C6:1 G5:1 E5:1", "F#5:.5 G5:.5 A5:1 D6:1 C6:1", "B5:1 G5:.5 B5:.5 D6:1 B5:1", "G5:2 r:2",
      ];
      const m = mix(total + 2);
      chords.forEach((c, bar) => {
        const b0 = bar * 4;
        const [r, , f5] = voice(CH[c], 2);
        [[0, r], [2, f5], [3.5, r]].forEach(([k, n], i) =>
          put(m, filt(osc({ type: "tri", f: mtof(n), dur: beat * (i === 2 ? 0.4 : 0.8), a: 0.01, d: 0.25, s: 0.5, r: 0.05, vol: 0.55 }), "lowpass", 600), (b0 + swing(k)) * beat));
        [0.5, 1.5, 2.5, 3.5].forEach((k) => voice(CH[c], 4).forEach((n) => put(m, toy(mtof(n), 0.3, 0.07), (b0 + swing(k)) * beat)));
        phrase(mel[bar], b0).forEach(([b, n, l]) => put(m, toy(n, Math.max(0.4, l * beat), 0.3), (bar * 4 + swing(b - b0)) * beat));
        [0, 2].forEach((k) => put(m, kick(0.4, 0.15, 100), (b0 + k) * beat));
        [1, 3].forEach((k) => put(m, snap(0.35, 1000 + bar * 2 + k), (b0 + k) * beat));
        for (let h = 0; h < 8; h++) put(m, shaker(h % 2 ? 0.05 : 0.08, 1020 + h), (b0 + swing(h * 0.5)) * beat);
      });
      return finish(loopFold(verb(m, { wet: 0.14, tail: 2 }), total), 0.8, true);
    },

    // ---------- every mode ----------
    wrong() { // not a word: a soft muted "bonk"
      const m = mix(0.45);
      put(m, filt(marimba("E4", 0.3, 0.6), "lowpass", 900), 0);
      put(m, filt(marimba("C4", 0.35, 0.6), "lowpass", 800), 0.09);
      put(m, wood(500, 0.4, 1100), 0);
      return finish(m, 0.75);
    },
    repeat() { // already found: knock-knock
      const m = mix(0.35);
      put(m, wood(1300, 0.7, 1110), 0);
      put(m, wood(1300, 0.55, 1111), 0.1);
      return finish(verb(m, { wet: 0.08, tail: 0.2 }), 0.7);
    },
    streak() { // INFINITO arcade: one more level in the streak
      const m = mix(0.7);
      ["G5", "C6", "E6"].forEach((n, i) => put(m, marimba(n, 0.4, 0.5), i * 0.05));
      put(m, glock("G6", 0.5, 0.25), 0.1);
      return finish(verb(m, { wet: 0.15, tail: 0.4 }), 0.85);
    },
    goldHints() { // a golden word found: its golden hints rain down (a glittery run, two bell hits)
      const m = mix(1.6);
      ["E6", "G#6", "B6", "E7", "G#7", "B7"].forEach((n, i) => put(m, glock(n, 0.5, 0.32 - i * 0.02), i * 0.045));
      ["B5", "E6"].forEach((n, i) => put(m, marimba(n, 0.45, 0.45), 0.3 + i * 0.12));
      put(m, bell("E6", 1.1, 0.28), 0.3);
      put(m, bell("B6", 1.1, 0.22), 0.42);
      put(m, filt(osc({ type: "noise", dur: 0.5, a: 0.05, d: 0.3, vol: 0.12, seed: 4242 }), "highpass", () => 7000, 1), 0);
      return finish(verb(m, { wet: 0.25, tail: 0.8 }), 0.85);
    },
    era() { // INFINITO arcade: era end (key change up)
      const m = mix(2.8);
      ["C5", "E5", "G5", "C6", "D6", "F#6", "A6", "D7"].forEach((n, i) => put(m, marimba(n, 0.5, 0.45), i * 0.06));
      ["D6", "F#6", "A6"].forEach((n) => put(m, bell(n, 2, 0.2), 0.5));
      ["D4", "F#4", "A4", "C#5"].forEach((n) => put(m, ep(n, 1.8, 0.18), 0.5));
      put(m, gong("D3", 2, 0.3), 0.5);
      [["A6", 0.7], ["D7", 0.85], ["F#7", 1.0]].forEach(([n, t]) => put(m, glock(n, 0.8, 0.13), t));
      return finish(verb(m, { wet: 0.25, tail: 1.2 }));
    },

    // ---------- BABEL ----------
    card() { // a card is picked: paper flip + chime
      const m = mix(1);
      put(m, filt(osc({ type: "noise", dur: 0.12, a: 0.02, d: 0.04, vol: 0.5, seed: 1200 }), "bandpass", (t) => 1500 + 9000 * t, 1.5), 0);
      put(m, bell("E6", 0.9, 0.3), 0.08);
      put(m, bell("B6", 0.9, 0.25), 0.15);
      put(m, glock("E7", 0.6, 0.12), 0.15);
      return finish(verb(m, { wet: 0.2, tail: 0.7 }), 0.85);
    },
    coin() { // coins: cling-cling
      const m = mix(0.7);
      put(m, glock("B6", 0.4, 0.4), 0);
      put(m, glock("E7", 0.6, 0.45), 0.07);
      return finish(verb(m, { wet: 0.15, tail: 0.4 }), 0.85);
    },
    buy() { // buying in the shop: coins falling + wooden till
      const m = mix(1);
      ["E7", "B6", "G#6", "E7"].forEach((n, i) => put(m, glock(n, 0.35, 0.3), i * 0.06));
      put(m, wood(900, 0.7, 1210), 0.28);
      put(m, marimba("E4", 0.4, 0.5), 0.28);
      put(m, bell("E6", 0.8, 0.25), 0.3);
      return finish(verb(m, { wet: 0.15, tail: 0.5 }), 0.85);
    },
    climb() { // SUBIR: a run up the stairs
      const m = mix(1);
      pentaC.slice(0, 11).forEach((n, i) => put(m, marimba(n, 0.3, 0.32 + i * 0.015), i * 0.03));
      put(m, bell("C7", 0.9, 0.3), 0.33);
      return finish(verb(m, { wet: 0.18, tail: 0.6 }), 0.85);
    },
    elite() { // an elite floor shows up: mysterious, a little dangerous
      const m = mix(2.4);
      ["A3", "E4", "A3", "E4", "A3", "F4"].forEach((n, i) => put(m, marimba(n, 0.4, 0.45), i * 0.14));
      ["A4", "C5", "E5", "G#5"].forEach((n) => put(m, osc({ type: "tri", f: n, dur: 1.6, a: 0.4, r: 0.4, vol: 0.08, trem: 0.5, tremRate: 7 }), 0.2));
      put(m, bell("E6", 1.4, 0.2), 0.84);
      put(m, bell("G#6", 1.4, 0.15), 0.98);
      put(m, gong("A2", 1.6, 0.25), 0.84);
      return finish(verb(m, { wet: 0.3, tail: 1.2 }));
    },
    eliteWin() { // elite floor passed: richer than a normal floor
      const m = mix(2.6);
      ["E5", "G#5", "B5", "D#6", "E6", "G#6", "B6"].forEach((n, i) => put(m, marimba(n, 0.5, 0.42), i * 0.05));
      ["E6", "G#6", "B6", "D#7"].forEach((n) => put(m, bell(n, 2, 0.16), 0.38));
      ["E4", "G#4", "B4", "D#5"].forEach((n) => put(m, ep(n, 1.8, 0.18), 0.38));
      for (let i = 0; i < 6; i++) put(m, glock(["B6", "E7", "G#7"][i % 3], 0.5, 0.12), 0.5 + i * 0.08);
      return finish(verb(m, { wet: 0.25, tail: 1.2 }));
    },
    bossIntro() { // the boss shows up: drum roll and a dark chord
      const m = mix(3.4);
      for (let i = 0; i < 14; i++) put(m, tom(110 + (i % 2) * 20, 0.2 + i * 0.035, 1220 + i), i * 0.09 * Math.pow(0.97, i));
      ["C3", "Eb3", "Gb3", "A3"].forEach((n) => put(m, ep(n, 2.2, 0.22), 1.15));
      put(m, gong("C2", 2.4, 0.45), 1.15);
      put(m, marimba("C3", 1, 0.6), 1.15);
      put(m, bell("Gb5", 1.6, 0.12), 1.3);
      return finish(verb(m, { wet: 0.3, tail: 1.5 }));
    },
    bossHit() { // each word that hurts the boss
      const m = mix(0.4);
      put(m, tom(150, 0.7, 1240), 0);
      put(m, marimba("G4", 0.3, 0.45), 0);
      put(m, wood(700, 0.5, 1241), 0);
      return finish(m, 0.8);
    },
    bossPhase() { // the boss gets angrier
      const m = mix(2.4);
      put(m, gong("D3", 2, 0.5), 0);
      ["A4", "F4", "D4", "C#4"].forEach((n, i) => put(m, marimba(n, 0.5, 0.45), 0.1 + i * 0.13));
      ["D3", "F3", "Ab3"].forEach((n) => put(m, ep(n, 1.6, 0.15), 0.62));
      put(m, tom(90, 0.6, 1250), 0.62);
      return finish(verb(m, { wet: 0.3, tail: 1.2 }));
    },
    bossDown() { // boss defeated: the big one
      const m = mix(4.2);
      for (let i = 0; i < 10; i++) put(m, tom(130 + (i % 3) * 15, 0.25 + i * 0.03, 1260 + i), i * 0.05);
      const mel = [[0.55, "C5"], [0.69, "E5"], [0.83, "G5"], [0.97, "C6"], [1.25, "G5"], [1.39, "C6"]];
      mel.forEach(([t, n]) => put(m, marimba(n, 0.5, 0.5), t));
      put(m, marimba("E6", 1.4, 0.55), 1.53);
      ["C6", "E6", "G6", "C7"].forEach((n) => put(m, bell(n, 2.4, 0.16), 1.53));
      ["C4", "E4", "G4", "B4"].forEach((n) => put(m, ep(n, 2.2, 0.17), 1.53));
      put(m, gong("C3", 2.4, 0.3), 1.53);
      [1.53, 1.8, 2.07].forEach((t, i) => put(m, clap(0.35, 1280 + i), t));
      for (let i = 0; i < 8; i++) put(m, glock(["C7", "E7", "G7", "C8"][i % 4], 0.5, 0.1), 1.7 + i * 0.07);
      return finish(verb(m, { wet: 0.25, tail: 1.4 }));
    },

    // ---------- FIESTA ----------
    roulette() { // the wheel: one click per slot (repeat it as it spins)
      const m = mix(0.12);
      put(m, wood(2600, 0.6, 1300), 0);
      put(m, marimba("A6", 0.08, 0.2), 0);
      return finish(m, 0.65);
    },
    rouletteStop() { // the wheel lands
      const m = mix(1.4);
      put(m, wood(2600, 0.6, 1310), 0);
      ["C6", "E6", "G6", "C7"].forEach((n, i) => put(m, marimba(n, 0.6, 0.45), 0.06 + i * 0.035));
      put(m, bell("C7", 1.2, 0.25), 0.2);
      return finish(verb(m, { wet: 0.2, tail: 0.8 }));
    },
    go() { // a mini game starts: slide whistle up + pop
      const m = mix(0.7);
      put(m, osc({ f: 500, f2: 1600, glide: 0.3, dur: 0.32, a: 0.02, r: 0.04, vol: 0.3, vib: 0.01, vibRate: 12 }), 0);
      put(m, pop(400, 1400, 0.6), 0.3);
      put(m, glock("C7", 0.4, 0.2), 0.32);
      return finish(verb(m, { wet: 0.12, tail: 0.4 }), 0.85);
    },
    right() { // right answer
      const m = mix(0.8);
      put(m, marimba("C6", 0.4, 0.5), 0);
      put(m, marimba("G6", 0.5, 0.5), 0.06);
      put(m, bell("C7", 0.7, 0.22), 0.06);
      put(m, glock("E7", 0.4, 0.12), 0.14);
      return finish(verb(m, { wet: 0.16, tail: 0.5 }), 0.85);
    },
    miss() { // wrong answer: a sad little bwomp
      const m = mix(0.8);
      put(m, filt(osc({ type: "tri", f: "D4", f2: "A3", glide: 0.35, dur: 0.45, a: 0.01, r: 0.15, vol: 0.5, vib: 0.03, vibRate: 7, vibDelay: 0.15 }), "lowpass", 1200), 0.08);
      put(m, filt(marimba("F4", 0.3, 0.5), "lowpass", 1200), 0);
      return finish(verb(m, { wet: 0.12, tail: 0.3 }), 0.75);
    },
    lifeLost() { // JUNTOS: a shared life is gone
      const m = mix(1.6);
      put(m, tom(90, 0.8, 1320), 0);
      ["E6", "C6", "A5"].forEach((n, i) => put(m, bell(n, 0.9, 0.22), 0.05 + i * 0.12));
      put(m, filt(osc({ type: "noise", dur: 0.15, a: 0.001, d: 0.04, vol: 0.25, seed: 1321 }), "highpass", 5000), 0.05);
      put(m, marimba("A3", 0.8, 0.5), 0.4);
      return finish(verb(m, { wet: 0.22, tail: 0.8 }));
    },
    speedUp() { // faster round
      const m = mix(1.4);
      let t = 0;
      for (let i = 0; i < 12; i++) {
        put(m, marimba(pentaC[Math.min(12, 2 + i)], 0.25, 0.35), t);
        t += 0.11 * Math.pow(0.85, i);
      }
      put(m, osc({ f: 700, f2: 2000, glide: 0.4, dur: 0.42, a: 0.02, r: 0.05, vol: 0.18 }), 0.2);
      put(m, bell("E7", 0.8, 0.22), t);
      return finish(verb(m, { wet: 0.15, tail: 0.5 }), 0.85);
    },
    tick() { // PATATA CALIENTE: one tick-tock (loop it, faster near the end)
      const m = mix(1);
      put(m, wood(2300, 0.7, 1330), 0);
      put(m, wood(1600, 0.7, 1331), 0.5);
      return finish(m, 0.7, true);
    },
    boom() { // the potato blows up: cartoon pop, not scary
      const m = mix(1.4);
      put(m, osc({ f: 160, f2: 40, glide: 0.3, dur: 0.5, a: 0.001, d: 0.2, vol: 0.9 }), 0);
      put(m, filt(osc({ type: "noise", dur: 0.5, a: 0.001, d: 0.12, vol: 0.8, seed: 1340 }), "lowpass", (t) => 4000 * Math.exp(-t / 0.15) + 300), 0);
      put(m, pop(250, 900, 0.5), 0);
      const R = rng(1341);
      for (let i = 0; i < 9; i++) put(m, glock(pentaC[6 + Math.floor(R() * 7)], 0.4, 0.1), 0.15 + i * 0.06 + R() * 0.03);
      return finish(verb(m, { wet: 0.18, tail: 0.6 }));
    },
    points() { // the score adds up: ding-ding-ding going up
      const m = mix(1.3);
      for (let i = 0; i < 10; i++) put(m, glock(pentaC[Math.min(12, 3 + i)], 0.25, 0.2 + i * 0.012), i * 0.07);
      put(m, bell("E7", 0.8, 0.25), 0.7);
      return finish(verb(m, { wet: 0.15, tail: 0.5 }), 0.85);
    },
    podium() { // the party is over: winners
      const m = mix(4.6);
      for (let i = 0; i < 12; i++) put(m, tom(120 + (i % 2) * 25, 0.2 + i * 0.03, 1350 + i), i * 0.06);
      const mel = [[0.75, "G5"], [0.89, "C6"], [1.03, "E6"], [1.17, "G6"], [1.45, "E6"], [1.59, "G6"]];
      mel.forEach(([t, n]) => { put(m, marimba(n, 0.5, 0.45), t); put(m, whistle(n, 0.13, 0.12), t); });
      put(m, marimba("C7", 1.5, 0.5), 1.75);
      put(m, whistle("C7", 1.2, 0.15), 1.75);
      ["C6", "E6", "G6"].forEach((n) => put(m, bell(n, 2.4, 0.16), 1.75));
      ["C4", "E4", "G4", "C5"].forEach((n) => put(m, ep(n, 2.4, 0.16), 1.75));
      for (let i = 0; i < 6; i++) put(m, clap(0.3, 1370 + i), 1.75 + i * 0.27);
      const R = rng(1380);
      for (let i = 0; i < 14; i++) put(m, glock(pentaC[5 + Math.floor(R() * 8)], 0.5, 0.08), 1.8 + i * 0.1 + R() * 0.04);
      return finish(verb(m, { wet: 0.22, tail: 1.3 }));
    },
    join() { // somebody joins the room
      const m = mix(0.6);
      put(m, pop(300, 1000, 0.5), 0);
      put(m, marimba("G5", 0.35, 0.4), 0.06);
      put(m, marimba("D6", 0.4, 0.4), 0.13);
      return finish(verb(m, { wet: 0.15, tail: 0.4 }), 0.8);
    },
  });

  // ---------- BARAJAR as a gust of air (the letters fly on screen) ----------
  function gust(dur, f0, fPeak, f1, vol, seed, q) {
    const up = dur * 0.45;
    return filt(
      osc({ type: "noise", dur, a: up, d: (dur - up) / 2.2, vol: vol == null ? 0.7 : vol, seed: seed || 1400 }),
      "bandpass",
      (t) => (t < up ? f0 * Math.pow(fPeak / f0, t / up) : fPeak * Math.pow(f1 / fPeak, (t - up) / (dur - up))),
      q || 1.1,
    );
  }
  Object.assign(caramelo, {
    air1() { // RÁFAGA: one soft gust and a tiny sparkle at the end
      const m = mix(0.6);
      put(m, gust(0.36, 350, 2600, 700, 0.8, 1400), 0);
      put(m, glock("E7", 0.35, 0.07), 0.2);
      put(m, glock("B6", 0.35, 0.06), 0.26);
      return finish(verb(m, { wet: 0.12, tail: 0.3 }), 0.75);
    },
    air2() { // RÁFAGA CON FICHAS: the gust carries little wooden tiles
      const m = mix(0.6);
      put(m, gust(0.38, 400, 2400, 800, 0.7, 1410), 0);
      const R = rng(1411);
      ["C7", "A6", "E6", "G6", "D6"].forEach((n, i) => put(m, marimba(n, 0.15, 0.13 - i * 0.012), 0.08 + i * 0.045 + R() * 0.015));
      return finish(verb(m, { wet: 0.12, tail: 0.3 }), 0.75);
    },
    air3() { // VAIVÉN: the air goes and comes back (two quick puffs)
      const m = mix(0.6);
      put(m, gust(0.2, 500, 2800, 1200, 0.65, 1420, 1.3), 0);
      put(m, gust(0.24, 1200, 2000, 400, 0.55, 1421, 1.3), 0.15);
      put(m, glock("A6", 0.3, 0.05), 0.3);
      return finish(verb(m, { wet: 0.1, tail: 0.3 }), 0.75);
    },
    air4() { // VIENTO Y CAMPANILLAS: a longer breeze through wind chimes
      const m = mix(0.8);
      put(m, gust(0.5, 300, 1800, 500, 0.6, 1430, 0.9), 0);
      const R = rng(1431);
      for (let i = 0; i < 5; i++) put(m, glock(pentaC[7 + Math.floor(R() * 6)], 0.45, 0.07), 0.12 + i * 0.07 + R() * 0.03);
      return finish(verb(m, { wet: 0.18, tail: 0.4 }), 0.75);
    },
  });

  // ---------- MÚSICA close to the current one: A minor, Am F C E, ~103 ppm, deep bass ----------
  const TWIN = {
    bpm: 103,
    halves: ["Am", "F", "C", "E"], // two beats each
    phrases: {
      P1: "E5:1 C5:1 A4:1.5 C5:.5 G4:.5 C5:.5 E5:1 D5:1 B4:.5 G#4:.5",
      P2: "A4:.5 C5:.5 E5:1 F5:1 E5:.5 C5:.5 E5:1 G5:1 G#5:1.5 r:.5",
      P3: "A5:1 G#5:.5 A5:.5 C6:1 A5:1 G5:.5 E5:.5 C5:1 B4:1 G#4:1",
      P4: "A4:1 B4:.5 C5:.5 A4:1 F4:1 E4:.5 G4:.5 C5:1 B4:2",
    },
    order: ["P1", "P2", "P1", "P3", "P4", "P2", "P3", "P4"], // 8 cycles of 2 bars = 16 bars
  };
  CH.E = ["E", "G#", "B"];
  function twinSong(build, wet, mel, lp) {
    const M = mel || TWIN;
    const beat = 60 / TWIN.bpm;
    const bars = M.order.length * 2;
    const total = bars * 4 * beat;
    const m = mix(total + 2);
    for (let h = 0; h < bars * 2; h++) {
      const c = TWIN.halves[h % 4];
      build.half(m, c, h * 2 * beat, beat, h);
    }
    M.order.forEach((p, k) =>
      phrase(M.phrases[p], k * 8).forEach(([b, n, l]) => build.note(m, n, b * beat, l * beat, k)));
    for (let b = 0; b < bars * 4; b++) build.beat(m, b * beat, b, beat);
    const dry = lp ? filt(filt(m, "lowpass", lp), "lowpass", lp) : m;
    return finish(loopFold(verb(dry, { wet: wet == null ? 0.14 : wet, tail: 2 }), total), 0.8, true);
  }
  function deepBass(m, c, at, beat, vol) {
    let [r] = voice(CH[c], 1);
    if (r < 28) r += 12; // keep the bass between E1 and D#2
    const v = vol || 0.28;
    put(m, osc({ f: mtof(r), dur: beat * 2, a: 0.02, d: 0.9, s: 0.6, r: 0.06, vol: v }), at);
    put(m, filt(osc({ type: "tri", f: mtof(r + 12), dur: beat * 2, a: 0.02, d: 0.6, s: 0.4, r: 0.06, vol: v * 0.9 }), "lowpass", 700), at);
  }
  Object.assign(caramelo, {
    twin1() { // GEMELA: electric piano + marimba melody + deep bass
      return twinSong({
        half(m, c, at, beat) {
          deepBass(m, c, at, beat);
          voice(CH[c], 3).forEach((n) => put(m, filt(ep(mtof(n + 12), beat * 2, 0.12), "lowpass", 2200), at));
        },
        note(m, n, at, l) { put(m, marimba(n, Math.max(0.5, l), 0.32), at); },
        beat(m, at, b) {
          put(m, kick(0.35, 0.18, 100), at);
          if (b % 2) put(m, filt(snare(0.12, 1500 + (b % 8)), "lowpass", 3000), at);
          put(m, shaker(0.05, 1510 + (b % 4)), at + (60 / TWIN.bpm) / 2);
        },
      });
    },
    twin2() { // GEMELA PUNTEADA: kalimba arpeggios, glockenspiel melody
      return twinSong({
        half(m, c, at, beat) {
          deepBass(m, c, at, beat, 0.14);
          const t = voice(CH[c], 4);
          [t[0], t[1], t[2], t[1]].forEach((n, i) => put(m, kalimba(mtof(n), 0.6, 0.28), at + i * beat * 0.5));
        },
        note(m, n, at, l) {
          put(m, glock(mtof(midi(n) + 12), Math.max(0.5, l), 0.2), at);
          put(m, marimba(n, Math.max(0.5, l), 0.32), at);
        },
        beat(m, at, b, beat) {
          put(m, kick(0.35, 0.18, 100), at);
          put(m, shaker(b % 2 ? 0.07 : 0.05, 1520 + (b % 4)), at + beat / 2);
          if (b % 4 === 3) put(m, wood(1300, 0.25, 1530 + (b % 16)), at);
        },
      });
    },
    twin3() { // GEMELA CÁLIDA: soft pad, whistle melody, low marimba pulse
      return twinSong({
        half(m, c, at, beat) {
          deepBass(m, c, at, beat, 0.3);
          put(m, softPad(voice(CH[c], 4).map(mtof), beat * 2 + 0.3, 0.14, 0.15), at);
          const [r] = voice(CH[c], 3);
          for (let i = 0; i < 4; i++) put(m, marimba(mtof(i % 2 ? r + 7 : r), 0.3, 0.3), at + i * beat * 0.5);
        },
        note(m, n, at, l) { put(m, whistle(n, l * (60 / TWIN.bpm) * 0.95 + 0.05, 0.2), at); },
        beat(m, at, b) {
          if (b % 2 === 0) put(m, kick(0.4, 0.2, 100), at);
          if (b % 2) put(m, clap(0.12, 1540 + (b % 8)), at);
        },
      }, 0.18);
    },
  });

  Object.assign(caramelo, {
    // GEMELA A + C: electric piano and pad, marimba melody with a soft whistle on top
    twin4() {
      return twinSong({
        half(m, c, at, beat) {
          deepBass(m, c, at, beat);
          voice(CH[c], 3).forEach((n) => put(m, filt(ep(mtof(n + 12), beat * 2, 0.1), "lowpass", 2200), at));
          put(m, softPad(voice(CH[c], 4).map(mtof), beat * 2 + 0.3, 0.08, 0.15), at);
          const [r] = voice(CH[c], 3);
          for (let i = 0; i < 4; i++) put(m, marimba(mtof(i % 2 ? r + 7 : r), 0.3, 0.16), at + i * beat * 0.5);
        },
        note(m, n, at, l) {
          put(m, marimba(n, Math.max(0.5, l), 0.28), at);
          put(m, whistle(n, l * (60 / TWIN.bpm) * 0.95 + 0.05, 0.11), at);
        },
        beat(m, at, b) {
          put(m, kick(0.35, 0.18, 100), at);
          if (b % 2) put(m, filt(snare(0.1, 1600 + (b % 8)), "lowpass", 3000), at);
          put(m, shaker(0.045, 1610 + (b % 4)), at + (60 / TWIN.bpm) / 2);
        },
      }, 0.16);
    },

    // ---------- choosing a mode on the start screen ----------
    modeArcade() { // INFINITO: a spiral that keeps going up
      const m = mix(1.2);
      ["C5", "E5", "G5", "C6", "E6", "G6", "C7"].forEach((n, i) => put(m, marimba(n, 0.35, 0.3 + i * 0.03), i * 0.05));
      ["D5", "G5", "B5", "D6", "G6", "B6", "D7"].forEach((n, i) => put(m, glock(n, 0.4, 0.06 + i * 0.01), 0.025 + i * 0.05));
      put(m, bell("G7", 0.8, 0.12), 0.36);
      return finish(verb(m, { wet: 0.2, tail: 0.6 }), 0.85);
    },
    modeClassic() { // CLÁSICO: the plain three notes, clean
      const m = mix(1);
      ["C5", "E5", "G5"].forEach((n, i) => put(m, marimba(n, 0.6, 0.5), i * 0.09));
      put(m, bell("C6", 0.9, 0.2), 0.18);
      ["C4", "E4", "G4"].forEach((n) => put(m, ep(n, 0.8, 0.12), 0.18));
      return finish(verb(m, { wet: 0.18, tail: 0.6 }), 0.85);
    },
    modeDaily() { // RETO DIARIO: a little clock chime, ding-dong
      const m = mix(1.4);
      put(m, bell("E6", 1.2, 0.35), 0);
      put(m, bell("C6", 1.3, 0.35), 0.22);
      put(m, glock("G6", 0.8, 0.12), 0.22);
      put(m, osc({ type: "tri", f: "C4", dur: 1, a: 0.1, r: 0.3, vol: 0.12 }), 0.22);
      return finish(verb(m, { wet: 0.22, tail: 0.8 }), 0.85);
    },
    modeBabel() { // BABEL: floors stacking up, a mysterious top
      const m = mix(1.6);
      ["A3", "C4", "E4", "G#4", "B4"].forEach((n, i) => {
        put(m, marimba(n, 0.4, 0.45), i * 0.11);
        put(m, wood(900 + i * 150, 0.3, 1700 + i), i * 0.11);
      });
      put(m, bell("E6", 1.1, 0.22), 0.55);
      put(m, bell("G#6", 1.1, 0.14), 0.62);
      put(m, gong("A2", 1.1, 0.18), 0.55);
      return finish(verb(m, { wet: 0.25, tail: 0.8 }), 0.85);
    },
    modeFiesta() { // FIESTA: whistle, pop and claps
      const m = mix(1.2);
      put(m, osc({ f: 600, f2: 1500, glide: 0.18, dur: 0.2, a: 0.01, r: 0.03, vol: 0.25, vib: 0.015, vibRate: 14 }), 0);
      put(m, pop(400, 1300, 0.55), 0.18);
      ["G5", "C6", "E6", "G6"].forEach((n, i) => put(m, marimba(n, 0.3, 0.38), 0.22 + i * 0.06));
      [0.24, 0.42].forEach((t, i) => put(m, clap(0.35, 1720 + i), t));
      put(m, glock("C7", 0.5, 0.15), 0.42);
      return finish(verb(m, { wet: 0.15, tail: 0.5 }), 0.85);
    },
  });

  // A second melody over the same chords: shorter notes, more of a hook
  const TWIN_HOOK = {
    phrases: {
      Q1: "A4:.5 A4:.5 C5:.5 E5:.5 F5:.5 E5:.5 C5:1 G4:.5 C5:.5 E5:.5 G5:.5 G#5:.5 F5:.5 E5:1",
      Q2: "A5:1 E5:1 F5:1.5 A5:.5 G5:1 E5:.5 C5:.5 B4:1 E5:1",
      Q3: "C5:.5 B4:.5 A4:1 A4:.5 C5:.5 F5:1 E5:.5 D5:.5 C5:1 B4:.5 C5:.5 D5:.5 B4:.5",
      Q4: "E5:2 F5:1 A5:1 G5:1.5 E5:.5 G#4:2",
    },
    order: ["Q1", "Q2", "Q1", "Q3", "Q2", "Q4", "Q1", "Q4"],
  };
  Object.assign(caramelo, {
    twin5() { // NOCTURNA: darker and lower, half-time drums
      return twinSong({
        half(m, c, at, beat) {
          deepBass(m, c, at, beat, 0.3);
          voice(CH[c], 3).forEach((n) => put(m, filt(ep(mtof(n), beat * 2, 0.16), "lowpass", 1400), at));
          put(m, filt(softPad(voice(CH[c], 4).map(mtof), beat * 2 + 0.3, 0.08, 0.3), "lowpass", 1200), at);
        },
        note(m, n, at, l) { put(m, filt(marimba(n, Math.max(0.6, l), 0.4), "lowpass", 1800), at); },
        beat(m, at, b) {
          if (b % 4 === 0) put(m, kick(0.4, 0.22, 95), at);
          if (b % 4 === 2) put(m, wood(900, 0.25, 1800 + (b % 16)), at);
          put(m, shaker(0.035, 1820 + (b % 4)), at + (60 / TWIN.bpm) / 2);
        },
      }, 0.22);
    },
    twin6() { // MISTERIO: rolling marimba arpeggio, bells on the melody
      return twinSong({
        half(m, c, at, beat) {
          deepBass(m, c, at, beat, 0.14);
          const t = voice(CH[c], 4);
          const pat = [t[0], t[1], t[2], t[0] + 12, t[2], t[1], t[0], t[1]];
          pat.forEach((n, i) => put(m, marimba(mtof(n), 0.25, i % 4 === 0 ? 0.42 : 0.3), at + i * beat * 0.25));
        },
        note(m, n, at, l) {
          put(m, bell(mtof(midi(n) + 12), Math.max(0.8, l * 0.8), 0.22), at);
          put(m, osc({ type: "tri", f: n, dur: l * (60 / TWIN.bpm), a: 0.05, r: 0.1, vol: 0.12 }), at);
        },
        beat(m, at, b) {
          if (b % 2 === 0) put(m, kick(0.22, 0.16, 100), at);
          if (b % 2) put(m, shaker(0.08, 1830 + (b % 4)), at);
        },
      }, 0.2);
    },
    twin7() { // AVENTURA: plucked bass, kalimba hook, claps
      return twinSong({
        half(m, c, at, beat) {
          let [r] = voice(CH[c], 2);
          for (let i = 0; i < 4; i++) put(m, ks(mtof(i % 2 ? r + 12 : r), beat * 0.5, 0.45, 0.993, 1840 + i), at + i * beat * 0.5);
          put(m, osc({ f: mtof(r - 12 < 28 ? r : r - 12), dur: beat * 2, a: 0.02, d: 0.6, s: 0.4, r: 0.05, vol: 0.18 }), at);
          voice(CH[c], 4).forEach((n) => [0.5, 1.5].forEach((k) => put(m, ep(mtof(n), beat * 0.4, 0.08), at + k * beat)));
        },
        note(m, n, at) {
          put(m, kalimba(n, 0.7, 0.3), at);
          put(m, marimba(n, 0.5, 0.18), at);
        },
        beat(m, at, b, beat) {
          put(m, kick(0.4, 0.16, 105), at);
          if (b % 2) put(m, clap(0.2, 1850 + (b % 8)), at);
          for (let i = 0; i < 4; i++) put(m, shaker(i % 2 ? 0.05 : 0.03, 1860 + i), at + i * beat * 0.25);
        },
      }, 0.12, TWIN_HOOK);
    },
    twin8() { // CAJA DE MÚSICA: music box melody, pizzicato, soft pad, almost no drums
      return twinSong({
        half(m, c, at, beat) {
          const [r, , f5] = voice(CH[c], 2);
          put(m, ks(mtof(r), beat, 0.5, 0.995, 1870), at);
          put(m, ks(mtof(f5), beat, 0.35, 0.995, 1871), at + beat);
          put(m, osc({ f: mtof(r), dur: beat * 2, a: 0.03, d: 0.8, s: 0.5, r: 0.05, vol: 0.12 }), at);
          put(m, softPad(voice(CH[c], 4).map(mtof), beat * 2 + 0.3, 0.1, 0.2), at);
        },
        note(m, n, at, l) {
          put(m, toy(mtof(midi(n) + 12), Math.max(0.6, l), 0.3), at);
          put(m, glock(mtof(midi(n) + 12), 0.6, 0.08), at);
        },
        beat(m, at, b, beat) {
          put(m, shaker(b % 2 ? 0.05 : 0.03, 1880 + (b % 4)), at + beat / 2);
          if (b % 4 === 0) put(m, kick(0.25, 0.15, 100), at);
        },
      }, 0.22, TWIN_HOOK);
    },
  });

  // ---------- countdown from 10 s: a soft tick each second, then the usual last 3 s ----------
  /** One soft tick (the game plays it each second from 10 to 4, at a volume it picks) */
  function softTick(vol, f, seed) {
    return sum([wood(f || 2000, vol, seed), osc({ f: (f || 2000) / 2, dur: 0.08, a: 0.001, d: 0.02, vol: vol * 0.3 })]);
  }
  Object.assign(caramelo, {
    tickSoft() {
      return finish(softTick(0.6, 2000, 1900), 0.6);
    },
    end10a() { // weak from 10, normal at 3
      const m = mix(13);
      for (let i = 0; i < 7; i++) put(m, softTick(0.6, 2000, 1900), i, 0.22);
      put(m, caramelo.end(), 7);
      return finish(m);
    },
    end10b() { // grows from 10 to 4, then the accent at 3
      const m = mix(13);
      for (let i = 0; i < 7; i++) put(m, softTick(0.6, 1700 + i * 70, 1910 + i), i, 0.08 + i * 0.05);
      put(m, caramelo.end(), 7);
      return finish(m);
    },
  });

  /** Kalimba without the bright "tine" click */
  function softKalimba(n, dur, vol) {
    const f = hz(n);
    const v = vol == null ? 0.4 : vol;
    return sum([
      osc({ f, dur: dur || 0.9, a: 0.004, d: 0.4, vol: v }),
      osc({ f: f * 2, dur: 0.3, a: 0.003, d: 0.08, vol: v * 0.15 }),
      osc({ f: f * 5.9, dur: 0.1, a: 0.002, d: 0.01, vol: v * 0.1 }),
    ]);
  }
  Object.assign(caramelo, {
    twin9() { // AVENTURA SUAVE: the same song, rounder (no bright clicks, softer claps, top rolled off)
      return twinSong({
        half(m, c, at, beat) {
          let [r] = voice(CH[c], 2);
          for (let i = 0; i < 4; i++) put(m, filt(ks(mtof(i % 2 ? r + 12 : r), beat * 0.5, 0.42, 0.99, 1840 + i), "lowpass", 2600), at + i * beat * 0.5);
          put(m, osc({ f: mtof(r - 12 < 28 ? r : r - 12), dur: beat * 2, a: 0.02, d: 0.6, s: 0.4, r: 0.05, vol: 0.2 }), at);
          voice(CH[c], 4).forEach((n) => [0.5, 1.5].forEach((k) => put(m, ep(mtof(n), beat * 0.45, 0.07), at + k * beat)));
        },
        note(m, n, at) {
          put(m, softKalimba(n, 0.8, 0.32), at);
          put(m, marimba(n, 0.5, 0.14), at);
        },
        beat(m, at, b, beat) {
          put(m, kick(0.4, 0.16, 105), at);
          if (b % 2) put(m, filt(clap(0.15, 1850 + (b % 8)), "lowpass", 4000), at);
          for (let i = 0; i < 2; i++) put(m, shaker(i ? 0.03 : 0.02, 1860 + i), at + i * beat * 0.5);
        },
      }, 0.14, TWIN_HOOK, 7000);
    },
  });

  // ---------- MÚSICA: six different directions ----------
  Object.assign(CH, {
    Dm9: ["D", "F", "A", "C", "E"], G13: ["G", "B", "F", "A", "E"], Cmaj9: ["C", "E", "G", "B", "D"],
    Am9: ["A", "C", "E", "G", "B"], A7: ["A", "C#", "E", "G"],
  });
  /** A 16-bar loop: o.bar draws each bar, o.mel the melodies [[bar, phrase, instrument]] */
  function songOf(o) {
    const beat = 60 / o.bpm;
    const bars = o.chords.length;
    const total = bars * 4 * beat;
    const m = mix(total + 2);
    const sw = (b) => (o.swing && Math.abs((b % 1) - 0.5) < 1e-6 ? Math.floor(b) + 0.5 + o.swing : b);
    o.chords.forEach((c, bar) => o.bar(m, c, bar * 4, beat, bar, sw));
    (o.mel || []).forEach(([bar, str, inst]) =>
      phrase(str, bar * 4).forEach(([b, n, l]) => inst(m, n, sw(b) * beat, l * beat, bar)));
    return finish(loopFold(verb(m, { wet: o.wet == null ? 0.14 : o.wet, tail: 2 }), total), 0.8, true);
  }
  const melAt = (start, list, inst) => list.map((str, i) => [start + i, str, inst]);
  function vibe(n, dur, vol) {
    const f = hz(n);
    return sum([
      osc({ f, dur: dur || 1.2, a: 0.003, d: 0.9, vol: vol == null ? 0.3 : vol, trem: 0.35, tremRate: 5 }),
      fm({ f: f * 4, ratio: 1, index: 0.5, idec: 0.05, dur: 0.15, a: 0.001, d: 0.04, vol: (vol == null ? 0.3 : vol) * 0.15 }),
    ]);
  }
  function crackle(sec, seed) {
    const m = mix(sec);
    const R = rng(seed || 2000);
    for (let t = 0; t < sec; t += 0.03 + R() * 0.25) put(m, osc({ type: "noise", dur: 0.004, a: 0.0005, d: 0.001, vol: 0.05 + R() * 0.1, seed: Math.floor(R() * 1e6) }), t);
    return filt(m, "bandpass", 2500, 0.7);
  }

  Object.assign(caramelo, {
    bg1() { // LO-FI: jazzy electric piano, lazy beat, a bit of vinyl
      const chords = [];
      for (let i = 0; i < 4; i++) chords.push("Dm9", "G13", "Cmaj9", "Am9");
      const mel = ["r:1 A5:.5 C6:.5 D6:1.5 r:.5", "r:.5 B5:.5 G5:1 F5:1 r:1", "E5:1 G5:.5 B5:1.5 r:1", "A5:2 r:2",
        "r:1 F5:.5 A5:.5 C6:1 E6:1", "D6:1.5 B5:.5 G5:1 r:1", "E6:.5 D6:.5 C6:.5 B5:.5 G5:2", "A5:3 r:1"];
      const inst = (m, n, at) => { put(m, kalimba(n, 0.9, 0.24), at); put(m, glock(n, 0.6, 0.05), at); };
      const beat = 60 / 80;
      const out = songOf({
        bpm: 80, chords, swing: 0.12, wet: 0.16,
        bar(m, c, b0, beat, bar, sw) {
          const v = voice(CH[c], 3);
          v.forEach((n) => put(m, filt(ep(mtof(n), beat * 2.6, 0.09), "lowpass", 1800), b0 * beat));
          v.slice(1).forEach((n) => put(m, filt(ep(mtof(n), beat * 1.2, 0.06), "lowpass", 1800), (b0 + 3.5) * beat));
          const [r] = voice(CH[c], 2);
          put(m, osc({ type: "tri", f: mtof(r), dur: beat * 1.5, a: 0.01, d: 0.5, s: 0.5, vol: 0.4 }), b0 * beat);
          put(m, osc({ type: "tri", f: mtof(r), dur: beat * 0.8, a: 0.01, d: 0.3, s: 0.4, vol: 0.3 }), (b0 + sw(2.5)) * beat);
          put(m, kick(0.45, 0.2, 90), b0 * beat);
          put(m, kick(0.35, 0.2, 90), (b0 + sw(2.5)) * beat);
          [1, 3].forEach((k) => put(m, filt(snare(0.22, 2100 + bar * 2 + k), "lowpass", 2500), (b0 + k) * beat));
          for (let h = 0; h < 8; h++) put(m, filt(hat(h % 2 ? 0.07 : 0.1, false, 2150 + h), "lowpass", 9000), (b0 + sw(h * 0.5)) * beat);
        },
        mel: [...melAt(4, mel, null), ...melAt(12, mel.slice(4), null)].map(([b, s]) => [b, s, inst]),
      });
      put(out, loopFold(crackle(16 * 4 * beat + 1, 2001), 16 * 4 * beat), 0, 0.5);
      return out;
    },
    bg2() { // PUZZLE POP: bright, bouncy, a melody you can whistle
      const chords = [];
      for (let i = 0; i < 4; i++) chords.push("C", "G", "Am", "F");
      const mel = ["E5:.5 G5:.5 C6:.5 G5:.5 A5:1 G5:1", "D5:.5 G5:.5 B5:.5 G5:.5 D6:1 B5:1", "C6:.5 B5:.5 A5:.5 E5:.5 C6:1 A5:1", "F5:.5 A5:.5 C6:.5 A5:.5 G5:2",
        "E5:.5 G5:.5 C6:.5 E6:.5 D6:1 C6:1", "B5:.5 D6:.5 G6:1 F6:.5 E6:.5 D6:1", "C6:.5 E6:.5 A6:1 G6:.5 E6:.5 C6:1", "D6:1 C6:.5 B5:.5 C6:2"];
      return songOf({
        bpm: 124, chords, wet: 0.12,
        bar(m, c, b0, beat, bar) {
          const t = voice(CH[c], 4);
          const arp = [t[0], t[1], t[2], t[1] + 12 > t[2] ? t[0] + 12 : t[1], t[2], t[1], t[0] + 12, t[2]];
          arp.forEach((n, i) => put(m, filt(ks(mtof(n), beat * 0.6, 0.22, 0.99, 2200 + i), "lowpass", 3500), (b0 + i * 0.5) * beat));
          const [r] = voice(CH[c], 2);
          [0, 1.5, 2, 3.5].forEach((k, i) => put(m, filt(osc({ type: "tri", f: mtof(i % 2 ? r + 12 : r), dur: beat * 0.45, a: 0.005, d: 0.2, s: 0.4, vol: 0.45 }), "lowpass", 900), (b0 + k) * beat));
          [0, 2].forEach((k) => put(m, kick(0.45, 0.16, 105), (b0 + k) * beat));
          [1, 3].forEach((k) => put(m, clap(0.22, 2230 + bar * 2 + k), (b0 + k) * beat));
          for (let h = 0; h < 8; h++) put(m, shaker(h % 2 ? 0.06 : 0.04, 2240 + h), (b0 + h * 0.5) * beat);
        },
        mel: [
          ...melAt(0, mel, (m, n, at) => put(m, marimba(n, 0.5, 0.3), at)),
          ...melAt(8, mel, (m, n, at) => { put(m, marimba(n, 0.5, 0.3), at); put(m, toy(mtof(midi(n) + 12), 0.4, 0.1), at); }),
        ],
      });
    },
    bg3() { // SYNTH SUAVE: soft retro synths, arpeggio with echo
      const chords = [];
      for (let i = 0; i < 4; i++) chords.push("F", "G", "Em", "Am");
      const mel = ["A5:1.5 G5:.5 F5:1 C5:1", "D5:1.5 E5:.5 G5:2", "B5:1 A5:.5 G5:.5 E5:2", "A5:3 r:1",
        "C6:1.5 A5:.5 F5:1 A5:1", "B5:1.5 G5:.5 D6:2", "E6:1 D6:.5 B5:.5 G5:2", "A5:2 E5:1 r:1"];
      const lead = (m, n, at, l) => put(m, echo(supersaw(n, l * 0.95, { det: [-6, 0, 6], a: 0.03, r: 0.12, vol: 0.12, cut: 1800, vib: 0.004, vibDelay: 0.3 }), 0.43, 0.3, 0.3, 1), at);
      return songOf({
        bpm: 100, chords, wet: 0.18,
        bar(m, c, b0, beat, bar) {
          voice(CH[c], 4).forEach((n, i) => put(m, supersaw(mtof(n), 4 * beat, { a: 0.4, r: 0.4, vol: 0.05, cut: 1200, seed: 2300 + i }), b0 * beat));
          const t = voice(CH[c], 5);
          const tones = [t[0], t[1], t[2], t[1]];
          const arp = mix(4 * beat + 0.1);
          for (let s = 0; s < 16; s++) put(arp, pluck(mtof(tones[s % 4]), beat * 0.22, 0.07, 1500), s * 0.25 * beat);
          put(m, echo(arp, beat * 0.75, 0.3, 0.25, 0), b0 * beat);
          const [r] = voice(CH[c], 2);
          for (let e = 0; e < 8; e++) put(m, pluck(mtof(e % 2 ? r + 12 : r), beat * 0.45, 0.28, 500), (b0 + e * 0.5) * beat);
          [0, 2].forEach((k) => put(m, kick(0.45, 0.22), (b0 + k) * beat));
          [1, 3].forEach((k) => put(m, filt(snare(0.25, 2350 + bar), "lowpass", 3500), (b0 + k) * beat));
          for (let h = 0; h < 8; h++) put(m, hat(0.05, false, 2360 + h), (b0 + h * 0.5) * beat);
        },
        mel: [...melAt(8, mel, lead)],
      });
    },
    bg4() { // CHIP SUAVE: rounded 8-bit, arcade but not shrill
      const chords = [];
      for (let i = 0; i < 4; i++) chords.push("C", "Am", "F", "G");
      const mel = ["G5:.5 E5:.5 C5:.5 E5:.5 G5:1 C6:1", "A5:.5 E5:.5 C5:.5 E5:.5 A5:2", "F5:.5 A5:.5 C6:.5 A5:.5 F6:1 E6:1", "D6:1 B5:.5 G5:.5 D6:2",
        "E6:.5 D6:.5 C6:.5 G5:.5 E5:1 G5:1", "A5:.5 C6:.5 E6:.5 C6:.5 A5:2", "F5:.5 G5:.5 A5:.5 C6:.5 F6:1 A6:1", "G6:1.5 F6:.5 D6:2"];
      const lead = (m, n, at, l) => put(m, filt(sq(n, l * 0.9, { duty: 0.25, vol: 0.13, vib: l >= 1 ? 0.006 : 0, vibDelay: 0.2 }), "lowpass", 2800), at);
      return songOf({
        bpm: 120, chords, wet: 0.1,
        bar(m, c, b0, beat, bar) {
          const t = voice(CH[c], 4);
          for (let s = 0; s < 16; s++) put(m, filt(sq(mtof(t[s % 3]), beat * 0.2, { duty: 0.125, vol: 0.04 }), "lowpass", 2500), (b0 + s * 0.25) * beat);
          const [r] = voice(CH[c], 2);
          for (let e = 0; e < 8; e++) put(m, tri(mtof(e % 2 ? r + 12 : r), beat * 0.42, { vol: 0.4 }), (b0 + e * 0.5) * beat);
          [0, 2].forEach((k) => put(m, filt(chipKick(0.35), "lowpass", 1500), (b0 + k) * beat));
          [1, 3].forEach((k) => put(m, filt(chipNoise(3000, 0.08, 0.15, 2400 + bar), "lowpass", 5000), (b0 + k) * beat));
          for (let h = 0; h < 8; h++) put(m, filt(chipNoise(9000, 0.02, 0.04, 2410 + h), "lowpass", 8000), (b0 + h * 0.5) * beat);
        },
        mel: [...melAt(0, mel, lead), ...melAt(8, mel, (m, n, at, l) => { lead(m, n, at, l); put(m, tri(mtof(midi(n) - 12), l * 0.9, { vol: 0.12 }), at); })],
      });
    },
    bg5() { // TRANQUILA: slow, pads, bells and a music box, no drums
      const chords = [];
      for (let i = 0; i < 4; i++) chords.push("Am7", "Fmaj7", "Cmaj7", "G");
      const mel = ["E5:2 G5:2", "A5:4", "G5:2 E5:1 D5:1", "D5:4", "C6:2 B5:2", "A5:2 C6:2", "E6:2 D6:1 B5:1", "B5:4"];
      return songOf({
        bpm: 72, chords, wet: 0.3,
        bar(m, c, b0, beat) {
          put(m, softPad(voice(CH[c], 4).map(mtof), 4 * beat + 0.5, 0.12, 0.8), b0 * beat);
          const t = voice(CH[c], 5);
          for (let e = 0; e < 8; e++) put(m, toy(mtof(t[[0, 1, 2, 1][e % 4]]), 0.5, 0.07), (b0 + e * 0.5) * beat);
          const [r] = voice(CH[c], 2);
          put(m, marimba(mtof(r + 12), 1.2, 0.3), b0 * beat);
          put(m, shaker(0.03, 2500), (b0 + 1) * beat);
          put(m, shaker(0.03, 2501), (b0 + 3) * beat);
        },
        mel: [
          ...melAt(4, mel, (m, n, at) => put(m, bell(n, 2.4, 0.16), at)),
          ...melAt(12, mel.slice(0, 4), (m, n, at) => put(m, glock(mtof(midi(n) + 12), 1.2, 0.12), at)),
        ],
      });
    },
    bg6() { // JAZZ DE CAFÉ: walking bass, brushes, vibraphone, swing
      const chords = [];
      for (let i = 0; i < 4; i++) chords.push("Dm7", "G7", "Cmaj7", "A7");
      const mel = ["F5:.5 A5:.5 C6:.5 E6:.5 D6:2", "B5:.5 D6:.5 F6:.5 D6:.5 B5:1 G5:1", "E5:1.5 G5:.5 B5:2", "A5:.5 C#6:.5 E6:.5 G6:.5 F6:1 E6:1",
        "D6:1 C6:.5 A5:.5 F5:2", "G5:.5 B5:.5 D6:.5 F6:.5 E6:2", "C6:1 E6:1 G6:1 B5:1", "A5:2 r:2"];
      return songOf({
        bpm: 112, chords, swing: 0.16, wet: 0.16,
        bar(m, c, b0, beat, bar, sw) {
          const v = voice(CH[c], 2);
          const next = voice(CH[chords[(bar + 1) % chords.length]], 2)[0];
          [v[0], v[1], v[2], next - 1].forEach((n, i) =>
            put(m, filt(sum([ks(mtof(n), beat * 0.95, 0.4, 0.995, 2600 + bar * 4 + i), osc({ type: "tri", f: mtof(n), dur: beat * 0.9, a: 0.01, d: 0.4, s: 0.4, vol: 0.2 })]), "lowpass", 900), (b0 + i) * beat));
          const up = voice(CH[c].slice(1), 4);
          [0, 2.5].forEach((k) => up.forEach((n) => put(m, filt(ep(mtof(n), beat * 0.5, 0.07), "lowpass", 2500), (b0 + sw(k)) * beat)));
          [0, 1, 1.5, 2, 3, 3.5].forEach((k, i) => put(m, filt(hat(i % 3 === 2 ? 0.05 : 0.08, true, 2620 + i), "bandpass", 6000), (b0 + sw(k)) * beat));
          [1, 3].forEach((k) => put(m, filt(osc({ type: "noise", dur: beat * 0.6, a: 0.06, d: 0.15, vol: 0.12, seed: 2630 + bar * 2 + k }), "bandpass", 1800, 0.6), (b0 + k) * beat));
          put(m, kick(0.3, 0.18, 90), b0 * beat);
        },
        mel: [...melAt(4, mel, (m, n, at, l) => put(m, vibe(n, Math.max(0.6, l + 0.3), 0.26), at)), ...melAt(12, mel.slice(0, 4), (m, n, at, l) => put(m, vibe(n, Math.max(0.6, l + 0.3), 0.26), at))],
      });
    },
  });

  // ---------- SÚPER LEXIO: its stinger ----------
  Object.assign(caramelo, {
    superLexio() { // SÚPER LEXIO starts: a riser, an impact, a supersaw chord stab and a glock run up
      const m = mix(2.2);
      put(m, riser(0.45, 0.35), 0);
      put(m, impact(0.8), 0.45);
      ["D5", "F5", "A5", "C6", "E6"].forEach((n) => put(m, supersaw(hz(n), 0.9, { vol: 0.12, cut: 4200, d: 0.5, s: 0.3 }), 0.45));
      ["D6", "F6", "A6", "C7", "E7", "A7"].forEach((n, i) => put(m, glock(n, 0.6, 0.22), 0.5 + i * 0.05));
      return finish(verb(m, { wet: 0.25, tail: 0.8 }), 0.9);
    },
    sign() { // a big sign crosses the screen (1,5 s, see ScreenSign): a whoosh in, a soft hit and an icy
      // shimmer as everything freezes, then a whoosh out as it leaves
      const m = mix(1.7);
      put(m, riser(0.2, 0.3, 57), 0);
      put(m, impact(0.45), 0.22);
      ["E7", "B6", "G7", "D7", "B7"].forEach((n, i) => put(m, glock(n, 0.7, 0.13 - i * 0.012), 0.24 + i * 0.035));
      put(m, bell("E6", 1.1, 0.07), 0.24);
      put(m, filt(osc({ type: "noise", dur: 0.32, a: 0.12, r: 0.06, vol: 0.26, seed: 61 }), "bandpass", (t) => 3200 * Math.pow(0.12, t / 0.32), 2), 1.22);
      return finish(verb(m, { wet: 0.22, tail: 0.5 }), 0.85);
    },
  });

  // ---------- SMALL UI SOUNDS: difficulty, how to play ----------
  Object.assign(caramelo, {
    pick() { // a difficulty picked: a short wooden double tap (pitched per difficulty when played)
      const m = mix(0.45);
      put(m, marimba("E5", 0.25, 0.45), 0);
      put(m, marimba("B5", 0.3, 0.4), 0.045);
      return finish(verb(m, { wet: 0.1, tail: 0.25 }), 0.8);
    },
    howto() { // how to play opens: a quick glockenspiel run up
      const m = mix(1);
      ["C6", "E6", "G6", "C7"].forEach((n, i) => put(m, glock(n, 0.5, 0.25 + i * 0.03), i * 0.05));
      put(m, marimba("C5", 0.5, 0.25), 0);
      return finish(verb(m, { wet: 0.2, tail: 0.5 }), 0.8);
    },
    step() { // next / previous step: a tiny kalimba pluck
      const m = mix(0.35);
      put(m, kalimba("A5", 0.25, 0.5), 0);
      put(m, glock("A6", 0.15, 0.06), 0);
      return finish(verb(m, { wet: 0.1, tail: 0.2 }), 0.8);
    },
    howtoDone() { // the last step (¡A JUGAR!): a small bright chord
      const m = mix(1);
      ["C5", "E5", "G5"].forEach((n) => put(m, marimba(n, 0.6, 0.35), 0));
      put(m, glock("E7", 0.6, 0.18), 0.06);
      put(m, glock("C7", 0.7, 0.2), 0.12);
      return finish(verb(m, { wet: 0.18, tail: 0.5 }), 0.8);
    },
  });

  // ---------- ROUND POINTS: a tick per line (played higher each time) and the total ----------
  Object.assign(caramelo, {
    tally() { // one line of points: a short marimba + glock blip on C5 (the game raises it line by line)
      const m = mix(0.4);
      put(m, marimba("C5", 0.22, 0.5), 0);
      put(m, glock("C7", 0.18, 0.08), 0.005);
      return finish(verb(m, { wet: 0.08, tail: 0.2 }), 0.8);
    },
    tallyTotal() { // the total: a quick roll up and a bright chord
      const m = mix(1.3);
      ["C5", "E5", "G5", "C6"].forEach((n, i) => put(m, marimba(n, 0.5, 0.35), i * 0.035));
      ["C6", "E6", "G6"].forEach((n) => put(m, marimba(n, 0.8, 0.22), 0.16));
      put(m, glock("G7", 0.7, 0.15), 0.16);
      put(m, glock("C8", 0.9, 0.12), 0.22);
      return finish(verb(m, { wet: 0.2, tail: 0.6 }), 0.85);
    },
  });

  // ---------- MUSIC OF THE ROUNDS: the home tune (chords and melody of bg1) with more rhythm. ----------
  // A tune per mode, each in four layers of the same length (0 the base; the
  // others come in as the levels go up, see hooks/useGameMusic.ts)
  const HOME = ["Dm9", "G13", "Cmaj9", "Am9", "Dm9", "G13", "Cmaj9", "Am9"];
  const TUNE = ["r:1 A5:.5 C6:.5 D6:1.5 r:.5", "r:.5 B5:.5 G5:1 F5:1 r:1", "E5:1 G5:.5 B5:1.5 r:1", "A5:2 r:2",
    "r:1 F5:.5 A5:.5 C6:1 E6:1", "D6:1.5 B5:.5 G5:1 r:1", "E6:.5 D6:.5 C6:.5 B5:.5 G5:2", "A5:3 r:1"];
  const lp = (x, f) => filt(x, "lowpass", f);
  const bassN = (n, d, vol) => osc({ type: "tri", f: mtof(n), dur: d, a: 0.006, d: d * 0.7, s: 0.35, vol });
  const part = (o, bar, mel, inst) => songOf({ wet: 0.12, ...o, bar: bar || (() => {}), mel: mel ? mel.map((s, i) => [i, s, inst]).filter(([, s]) => s) : [] });
  const homeInst = (v) => (m, n, at) => { put(m, kalimba(n, 0.8, 0.24 * v), at); put(m, glock(n, 0.6, 0.05 * v), at); };
  const seedOf = (bar, k) => 7000 + bar * 40 + k;
  const only = (t, keep) => t.map((s, i) => (keep.includes(i) ? s : null));
  const roll = (m, b0, beat, bar, vol) => { for (let i = 0; i < 8; i++) put(m, filt(snare(vol * (0.4 + i * 0.09), seedOf(bar, 30 + i)), "highpass", 700), (b0 + 2 + i * 0.25) * beat); };

  const slow = (s) => s.split(" ").map((t) => { const [n, l] = t.split(":"); return n + ":" + parseFloat(l) * 2; }).join(" ");
  const HOME2 = HOME.flatMap((c) => [c, c]);
  // (the melody at the home's own speed, over a beat twice as fast)
  const wide = (o, bar, keep, inst) => songOf({ wet: 0.13, ...o, bar: bar || (() => {}), mel: keep ? TUNE.map((s, i) => [i * 2, slow(s), inst]).filter((_, i) => keep.includes(i)) : [] });
  const ALL = [0, 1, 2, 3, 4, 5, 6, 7], H1 = [0, 1, 4, 5], H2 = [2, 3, 6, 7];
  const E = { bpm: 160, chords: HOME2 };

  const A = { bpm: 100, chords: HOME, swing: 0.1 }, B = { bpm: 112, chords: HOME };
  Object.assign(caramelo, {
    // PULSO (INFINITO): the home's own instruments, with a beat that walks
    pulso0: () => part(A, (m, c, b0, beat, bar, sw) => {
      const v = voice(CH[c], 3), [r] = voice(CH[c], 2);
      [0, 1.5, 3].forEach((b, i) => v.slice(i ? 1 : 0).forEach((n) => put(m, lp(ep(mtof(n), beat * (i ? 0.7 : 1.3), i ? 0.06 : 0.085), 2000), (b0 + sw(b)) * beat)));
      [[0, r, 0.9], [1.5, r, 0.4], [2, r + 12, 0.4], [2.5, r, 0.8], [3.5, r + 7, 0.4]].forEach(([b, n, d]) => put(m, bassN(n, beat * d, 0.4), (b0 + sw(b)) * beat));
      [0, 2.5].forEach((b) => put(m, kick(0.5, 0.2, 100), (b0 + sw(b)) * beat));
      [1, 3].forEach((b) => put(m, lp(snare(0.24, seedOf(bar, b)), 3200), (b0 + b) * beat));
      for (let h = 0; h < 8; h++) put(m, lp(hat(h % 2 ? 0.07 : 0.1, false, 7100 + h), 9500), (b0 + sw(h * 0.5)) * beat);
    }, only(TUNE, [0, 1, 4, 5]), homeInst(0.75)),
    pulso1: () => part(A, (m, c, b0, beat, bar, sw) => {
      for (let s = 0; s < 16; s++) put(m, shaker(s % 4 === 2 ? 0.2 : 0.1, 7200 + s), (b0 + s * 0.25) * beat);
      [1, 3].forEach((b) => put(m, snap(0.32, seedOf(bar, b)), (b0 + b) * beat));
      const t = voice(CH[c], 4);
      [0.5, 1.5, 2.5, 3.5].forEach((b, i) => put(m, marimba(mtof(t[(i + 1) % t.length]), 0.35, 0.2), (b0 + sw(b)) * beat));
    }),
    pulso2: () => part(A, (m, c, b0, beat, bar) => {
      [0, 1, 2, 3].forEach((b) => put(m, kick(0.42, 0.15, 105), (b0 + b) * beat));
      [1, 3].forEach((b) => put(m, clap(0.3, seedOf(bar, b)), (b0 + b) * beat));
      if (bar % 4 === 3) roll(m, b0, beat, bar, 0.16);
    }, only(TUNE, [2, 3, 6, 7]), homeInst(0.9)),
    pulso3: () => part({ ...A, wet: 0.16 }, (m, c, b0, beat) => {
      const t = voice(CH[c], 5), arp = [t[0], t[1], t[2], t[3] || t[2], t[2], t[1]];
      for (let s = 0; s < 16; s++) put(m, kalimba(mtof(arp[s % 6]), 0.3, s % 4 ? 0.09 : 0.14), (b0 + s * 0.25) * beat);
      put(m, softPad(voice(CH[c], 4).map(mtof), 4 * beat + 0.2, 0.06, 0.1), b0 * beat);
    }, TUNE, (m, n, at, l) => put(m, vibe(hz(n) * 2, Math.max(0.4, l), 0.13), at)),

    // SALTO (RETO DIARIO, CLÁSICO): marimba, claps and a bouncing bass
    salto0: () => part(B, (m, c, b0, beat, bar) => {
      const t = voice(CH[c], 4), [r] = voice(CH[c], 2);
      [0, 0.75, 1.5, 2.5, 3.25].forEach((b, i) => t.slice(0, 3).forEach((n) => put(m, marimba(mtof(n), 0.35, i ? 0.12 : 0.16), (b0 + b) * beat)));
      [[0, r], [0.75, r], [1.5, r + 12], [2, r], [2.75, r + 7], [3.5, r + 12]].forEach(([b, n]) => put(m, bassN(n, beat * 0.55, 0.42), (b0 + b) * beat));
      [0, 1.5, 2].forEach((b) => put(m, kick(0.5, 0.17, 110), (b0 + b) * beat));
      [1, 3].forEach((b) => put(m, snap(0.36, seedOf(bar, b)), (b0 + b) * beat));
      for (let h = 0; h < 8; h++) put(m, hat(h % 2 ? 0.1 : 0.06, false, 7300 + h), (b0 + h * 0.5) * beat);
    }, only(TUNE, [0, 1, 4, 5]), (m, n, at) => { put(m, marimba(n, 0.6, 0.3), at); put(m, glock(n, 0.4, 0.05), at); }),
    salto1: () => part(B, (m, c, b0, beat, bar) => {
      for (let s = 0; s < 16; s++) put(m, shaker([0.2, 0.08, 0.13, 0.1][s % 4], 7400 + s), (b0 + s * 0.25) * beat);
      [1, 3].forEach((b) => put(m, clap(0.32, seedOf(bar, b)), (b0 + b) * beat));
      [0.75, 2.25, 3.5].forEach((b, i) => put(m, wood(i === 1 ? 900 : 1200, 0.2, seedOf(bar, 10 + i)), (b0 + b) * beat));
    }),
    salto2: () => part(B, (m, c, b0, beat, bar) => {
      const t = voice(CH[c], 5);
      [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].forEach((b, i) => put(m, pluck(mtof(t[[0, 2, 1, 2, 0, 2, 1, 3][i] % t.length]), beat * 0.4, 0.13, 2600), (b0 + b) * beat));
      [0, 1, 2, 3].forEach((b) => put(m, kick(0.4, 0.14, 115), (b0 + b) * beat));
      if (bar % 4 === 3) roll(m, b0, beat, bar, 0.16);
    }, only(TUNE, [2, 3, 6, 7]), (m, n, at) => { put(m, marimba(n, 0.6, 0.32), at); put(m, glock(n, 0.5, 0.06), at); }),
    salto3: () => part({ ...B, wet: 0.16 }, (m, c, b0, beat, bar) => {
      const t = voice(CH[c], 4);
      [0.5, 1.5, 2.5, 3.5].forEach((b) => t.forEach((n) => put(m, supersaw(mtof(n), beat * 0.3, { vol: 0.05, cut: 3000, a: 0.004, r: 0.04 }), (b0 + b) * beat)));
      for (let h = 0; h < 4; h++) put(m, hat(0.12, true, seedOf(bar, 20 + h)), (b0 + h + 0.5) * beat);
    }, TUNE, (m, n, at, l) => { put(m, glock(hz(n) * 2, 0.6, 0.11), at); put(m, marimba(hz(n) * 2, 0.35, 0.14), at); }),

    // DOBLE (SPRINT): the home tune at its own speed, over a light drum & bass twice as fast
    doble0: () => wide(E, (m, c, b0, beat, bar) => {
      const v = voice(CH[c], 3), [r] = voice(CH[c], 2);
      if (bar % 2 === 0) v.forEach((n) => put(m, lp(ep(mtof(n), beat * 5, 0.09), 1900), b0 * beat));
      else v.slice(1).forEach((n) => put(m, lp(ep(mtof(n), beat * 2.2, 0.06), 1900), (b0 + 2.5) * beat));
      put(m, bassN(r, beat * 2.2, 0.46), b0 * beat); put(m, bassN(r, beat * 1.2, 0.36), (b0 + 2.5) * beat);
      [0, 2.5].forEach((b) => put(m, kick(0.5, 0.16, 105), (b0 + b) * beat));
      [1, 3].forEach((b) => put(m, lp(snare(0.26, seedOf(bar, b)), 4200), (b0 + b) * beat));
      for (let h = 0; h < 8; h++) put(m, lp(hat(h % 2 ? 0.05 : 0.08, false, 8100 + h), 9500), (b0 + h * 0.5) * beat);
    }, H1, homeInst(0.9)),
    doble1: () => wide(E, (m, c, b0, beat, bar) => {
      for (let s = 0; s < 16; s++) put(m, shaker([0.15, 0.05, 0.1, 0.07][s % 4], 8200 + s), (b0 + s * 0.25) * beat);
      [1.75, 2.25, 3.75].forEach((b, i) => put(m, filt(snare(0.09, seedOf(bar, 10 + i)), "highpass", 900), (b0 + b) * beat));
      [1, 3].forEach((b) => put(m, snap(0.26, seedOf(bar, b)), (b0 + b) * beat));
    }),
    doble2: () => wide(E, (m, c, b0, beat, bar) => {
      const t = voice(CH[c], 4);
      [0, 1, 2, 3, 2, 1, 3, 2].forEach((k, i) => put(m, marimba(mtof(t[k % t.length]), 0.25, i % 2 ? 0.1 : 0.16), (b0 + i * 0.5) * beat));
      if (bar % 8 === 7) roll(m, b0, beat, bar, 0.16);
    }, H2, homeInst(1.05)),
    doble3: () => wide({ ...E, wet: 0.18 }, (m, c, b0, beat, bar) => {
      if (bar % 2 === 0) put(m, softPad(voice(CH[c], 4).map(mtof), 8 * beat + 0.2, 0.07, 0.15), b0 * beat);
      for (let h = 0; h < 4; h++) put(m, hat(0.1, true, seedOf(bar, 20 + h)), (b0 + h + 0.5) * beat);
      const [r] = voice(CH[c], 2); [0.5, 1.5, 3.5].forEach((b) => put(m, bassN(r + 12, beat * 0.4, 0.26), (b0 + b) * beat));
    }, ALL, (m, n, at, l) => put(m, vibe(hz(n) * 2, Math.max(0.4, l), 0.13), at)),

  });

  // ASALTO (BABEL, chosen by the user): a theme of its own, not the home's;
  // film score, twice as long (16 bars). Strings that push, war drums, horns
  // and a choir. Its instruments:
  Object.assign(CH, { Bb: ["Bb", "D", "F"], Gm: ["G", "Bb", "D"], A: ["A", "C#", "E"] });
  /** Puts a sound at a beat of the bar */
  const X = (b0, beat, m) => (b, s, g) => put(m, s, (b0 + b) * beat, g);
  const spic = (n, d, v, sd) => supersaw(mtof(n), d, { vol: v, cut: 3000, det: [-9, 0, 8], a: 0.008, d: d * 0.6, s: 0.15, r: 0.03, seed: sd || 9000 });
  const bow = (n, d, v, cut) => supersaw(hz(n), d, { vol: v, cut: cut || 3000, det: [-10, -3, 4, 11], a: 0.05, r: 0.12, vib: 0.005, vibRate: 5.6, vibDelay: 0.2, seed: 9010 });
  /** Brass: the filter opens with the breath and settles */
  const horn = (n, d, v, bright) => {
    const f = hz(n), b = bright || 1;
    return filt(osc({ type: "saw", f, dur: d, det: [-5, 0, 5], a: 0.025, r: 0.09, vol: v, vib: 0.004, vibRate: 5.2, vibDelay: 0.3, seed: 9020 }), "lowpass",
      (t) => 300 + f * 1.2 + 2400 * b * (1 - Math.exp(-t / 0.035)) * (0.55 + 0.45 * Math.exp(-t / 0.25)), 0.8);
  };
  /** A choir's "ah": saws through three formants */
  const choir = (notes, d, v) => {
    const src = sum(notes.map((n, i) => osc({ type: "saw", f: mtof(n), dur: d, det: [-13, -5, 6, 14], a: 0.12, r: 0.25, vol: v, vib: 0.006, vibRate: 4.6 + i * 0.3, vibDelay: 0.1, seed: 9030 + i })));
    return sum([[700, 1.1, 4], [1150, 0.8, 5], [2700, 0.35, 6]].map(([f, g, q]) => { const y = filt(src, "bandpass", f, q); for (let i = 0; i < y.length; i++) y[i] *= g; return y; }));
  };
  const taiko = (v, sd, f) => sum([
    osc({ f: f || 92, f2: 46, glide: 0.12, dur: 0.75, a: 0.001, d: 0.26, vol: v }),
    lp(osc({ type: "noise", dur: 0.12, a: 0.0005, d: 0.03, vol: v * 0.9, seed: sd }), 1100),
  ]);
  const crash = (v, sd) => filt(osc({ type: "noise", dur: 1.8, a: 0.002, d: 0.5, vol: v, seed: sd }), "highpass", 4200);
  const theme = (o, bar, list, from, inst) => songOf({ wet: 0.16, ...o, bar: bar || (() => {}), mel: (list || []).map((s, i) => [from + i, s, inst]) });
  const both = (o, bar, a, b, inst) => songOf({ wet: 0.16, ...o, bar, mel: [...a, ...b].map((s, i) => [i, s, inst]) });
  const march = (at, bar, v) => { for (let s = 0; s < 16; s++) { const g = [1, 0, 0.35, 0.35, 0.8, 0, 0.35, 0, 1, 0, 0.35, 0.35, 0.8, 0.35, 0.5, 0.6][s]; if (g) at(s * 0.25, filt(snare(v * g, seedOf(bar, s)), "highpass", 350)); } };

  const AS = { bpm: 130, chords: ["Dm", "Bb", "F", "C", "Dm", "Bb", "Gm", "A", "Bb", "C", "Dm", "F", "Gm", "Bb", "C", "A"] };
  const asA = ["D4:1.5 E4:.5 F4:1 A4:1", "Bb4:1.5 A4:.5 F4:2", "A4:1.5 G4:.5 F4:1 C5:1", "G4:3 r:1", "D4:1.5 E4:.5 F4:1 A4:1", "D5:1.5 C5:.5 Bb4:2", "Bb4:1 A4:1 G4:1 D5:1", "C#5:3 r:1"];
  const asB = ["D5:1.5 F5:.5 D5:1 Bb4:1", "E5:1.5 C5:.5 G4:2", "F5:1.5 E5:.5 D5:1 A4:1", "C5:3 A4:1", "Bb4:1 D5:1 G5:1.5 F5:.5", "F5:1.5 D5:.5 Bb4:2", "E5:1 G5:1 C5:1 E5:1", "A4:1 C#5:1 E5:2"];
  Object.assign(caramelo, {
    asalto0: () => theme({ ...AS, wet: 0.24 }, (m, c, b0, beat, bar) => {
      const at = X(b0, beat, m), [r] = voice(CH[c], 2), v = voice(CH[c], 3);
      [0, 0, 1, 0, 2, 0, 1, 0].forEach((k, i) => at(i * 0.5, spic(v[k], beat * 0.4, i % 4 ? 0.17 : 0.27, 9000 + i)));
      at(0, bassN(r, beat * 1.9, 0.42)); at(2, bassN(r, beat * 1.9, 0.36));
      [[0, 0.7], [1.5, 0.4], [2, 0.6], [3.5, 0.4]].forEach(([b, g], i) => at(b, taiko(g, seedOf(bar, i))));
    }, asA, 0, (m, n, at, l) => { put(m, horn(n, l * 0.95, 0.34), at); put(m, horn(hz(n) / 2, l * 0.95, 0.16, 0.6), at); }),
    asalto1: () => theme({ ...AS, wet: 0.18 }, (m, c, b0, beat, bar) => {
      const at = X(b0, beat, m), v = voice(CH[c], 4);
      for (let s = 0; s < 16; s++) at(s * 0.25, spic(v[[0, 1, 2, 1][s % 4]], beat * 0.22, s % 4 ? 0.13 : 0.22, 9200 + (s % 4)));
      march(at, bar, 0.17);
    }),
    asalto2: () => theme({ ...AS, wet: 0.24 }, (m, c, b0, beat, bar) => {
      const at = X(b0, beat, m);
      [[0, 0.7, 80], [0.75, 0.4, 110], [1.5, 0.5, 95], [2, 0.65, 80], [2.5, 0.35, 110], [3, 0.5, 95], [3.5, 0.45, 125]].forEach(([b, g, f], i) => at(b, taiko(g, seedOf(bar, i), f)));
      if (bar % 4 === 0) at(0, crash(0.3, seedOf(bar, 9)));
      if (bar % 8 === 7) roll(m, b0, beat, bar, 0.26);
    }, asB, 8, (m, n, at, l) => { put(m, horn(n, l * 0.95, 0.34, 1.3), at); put(m, horn(hz(n) / 2, l * 0.95, 0.2), at); }),
    asalto3: () => both({ ...AS, wet: 0.3 }, (m, c, b0, beat) => {
      put(m, choir(voice(CH[c], 4), 4 * beat + 0.1, 0.3), b0 * beat);
    }, asA, asB, (m, n, at, l) => put(m, bow(hz(n) * 2, l, 0.18, 4200), at)),
  });

  // VERBENA (FIESTA): a theme of its own, a street party: a bouncing bass and
  // chords on the off beat, a marimba tune that a brass band answers (16 bars)
  const VE = { bpm: 126, chords: ["C", "Am", "F", "G", "C", "Am", "Dm", "G", "F", "G", "Em", "Am", "F", "G", "C", "G"] };
  const veA = ["G5:.5 E5:.5 G5:.5 A5:1 G5:.5 E5:1", "C6:1 A5:.5 E5:.5 A5:2", "A5:.5 F5:.5 A5:.5 C6:1 A5:.5 F5:1", "B5:1 D6:.5 B5:.5 G5:2",
    "G5:.5 E5:.5 G5:.5 A5:1 G5:.5 E5:1", "C6:1 D6:.5 C6:.5 A5:2", "F5:.5 A5:.5 D6:.5 C6:1 A5:.5 F5:1", "G5:1 A5:.5 B5:.5 D6:1 r:1"];
  const veB = ["C6:1.5 A5:.5 F5:1 A5:1", "B5:1.5 D6:.5 G5:2", "B5:1 G5:.5 E5:.5 G5:1 B5:1", "C6:1.5 B5:.5 A5:2",
    "A5:.5 C6:.5 F6:1 E6:.5 D6:.5 C6:1", "D6:1.5 B5:.5 G5:1 D6:1", "E6:1 D6:.5 C6:.5 G5:1 E5:1", "G5:.5 A5:.5 B5:.5 D6:.5 G6:1 r:1"];
  Object.assign(caramelo, {
    verbena0: () => theme({ ...VE, wet: 0.13 }, (m, c, b0, beat, bar) => {
      const at = X(b0, beat, m), t = voice(CH[c], 4), [r] = voice(CH[c], 2);
      [0.5, 1.5, 2.5, 3.5].forEach((b, i) => t.forEach((n) => { at(b, lp(ep(mtof(n), beat * 0.4, i % 2 ? 0.09 : 0.11), 2600)); at(b, marimba(mtof(n), 0.25, 0.08)); }));
      [[0, r, 0.7], [1, r + 7, 0.6], [2, r, 0.7], [2.5, r + 12, 0.35], [3, r + 7, 0.6]].forEach(([b, n, d]) => at(b, bassN(n, beat * d, 0.44)));
      [0, 2].forEach((b) => at(b, kick(0.5, 0.17, 110)));
      [1, 3].forEach((b) => at(b, snap(0.34, seedOf(bar, b))));
      for (let h = 0; h < 8; h++) at(h * 0.5, hat(h % 2 ? 0.1 : 0.05, false, 9300 + h));
    }, veA, 0, (m, n, at) => { put(m, marimba(n, 0.6, 0.32), at); put(m, glock(n, 0.4, 0.05), at); }),
    verbena1: () => theme({ ...VE, wet: 0.12 }, (m, c, b0, beat, bar) => {
      const at = X(b0, beat, m);
      for (let s = 0; s < 16; s++) at(s * 0.25, shaker([0.18, 0.07, 0.13, 0.09][s % 4], 9400 + s));
      [1, 3].forEach((b) => at(b, clap(0.32, seedOf(bar, b))));
      // (the clave: three and two)
      (bar % 2 ? [1, 2] : [0, 1.5, 3]).forEach((b, i) => at(b, wood(1250, 0.24, seedOf(bar, 10 + i))));
    }),
    verbena2: () => theme({ ...VE, wet: 0.16 }, (m, c, b0, beat, bar) => {
      const at = X(b0, beat, m), t = voice(CH[c], 4);
      [0, 1, 2, 3].forEach((b) => at(b, kick(0.4, 0.14, 115)));
      if (bar < 8) [1.5, 2].forEach((b, i) => t.forEach((n) => at(b, horn(mtof(n), beat * (i ? 0.7 : 0.3), 0.08))));
      if (bar % 8 === 7) roll(m, b0, beat, bar, 0.2);
    }, veB, 8, (m, n, at, l) => { put(m, horn(n, l * 0.9, 0.24, 1.2), at); put(m, horn(hz(n) / 2, l * 0.9, 0.14), at); }),
    verbena3: () => both({ ...VE, wet: 0.18 }, (m, c, b0, beat, bar) => {
      const at = X(b0, beat, m), t = voice(CH[c], 4);
      [0.5, 1.5, 2.5, 3.5].forEach((b) => t.forEach((n) => at(b, supersaw(mtof(n), beat * 0.28, { vol: 0.045, cut: 3000, a: 0.004, r: 0.04 }))));
      for (let h = 0; h < 4; h++) at(h + 0.5, hat(0.11, true, seedOf(bar, 20 + h)));
      if (bar % 8 === 0) at(0, crash(0.2, seedOf(bar, 9)));
    }, veA, veB, (m, n, at) => { put(m, glock(hz(n) * 2, 0.6, 0.11), at); put(m, kalimba(hz(n) * 2, 0.4, 0.14), at); }),
  });

  // ---------- BABEL and INFINITO: what moves between floors and levels ----------
  Object.assign(caramelo, {
    storey() { // a storey of the tower lands (played higher each time)
      const m = mix(0.4);
      put(m, tom(150, 0.55, 2100), 0);
      put(m, wood(520, 0.6, 2101), 0);
      put(m, marimba("C5", 0.2, 0.3), 0.005);
      return finish(m, 0.75);
    },
    floorWon() { // the floor just won fills up (0,75 s) and jumps with a burst of tiles
      const m = mix(2.2);
      put(m, riser(0.72, 0.16, 2110), 0.02);
      pentaC.slice(0, 9).forEach((n, i) => put(m, marimba(n, 0.3, 0.2 + i * 0.025), 0.05 + i * 0.075));
      put(m, impact(0.35), 0.76);
      ["C5", "E5", "G5"].forEach((n) => put(m, marimba(n, 0.7, 0.4), 0.76));
      ["C6", "E6", "G6"].forEach((n) => put(m, bell(n, 1.2, 0.14), 0.76));
      const R = rng(2111);
      for (let i = 0; i < 7; i++) put(m, glock(pentaC[6 + Math.floor(R() * 7)], 0.35, 0.1), 0.86 + i * 0.05 + R() * 0.02);
      return finish(verb(m, { wet: 0.18, tail: 0.6 }), 0.85);
    },
    arrive() { // the camera stops and the place you get to is marked
      const m = mix(0.9);
      put(m, tom(120, 0.4, 2120), 0);
      put(m, marimba("G5", 0.4, 0.42), 0);
      put(m, marimba("C6", 0.5, 0.42), 0.07);
      put(m, bell("G6", 0.8, 0.14), 0.07);
      return finish(verb(m, { wet: 0.16, tail: 0.4 }), 0.8);
    },
    awning() { // the shop's awning rolls up: canvas, its ratchet and the shop's little bell
      const m = mix(1.9);
      put(m, gust(0.95, 260, 900, 1500, 0.4, 2130, 1), 0);
      for (let i = 0; i < 12; i++) put(m, wood(1100 + i * 60, 0.24 + i * 0.01, 2131 + i), 0.08 + 0.85 * Math.pow(i / 12, 0.8));
      put(m, tom(170, 0.35, 2150), 0.98);
      [["E7", 1.02], ["C7", 1.15]].forEach(([n, t]) => put(m, bell(n, 0.8, 0.24), t));
      return finish(verb(m, { wet: 0.16, tail: 0.5 }), 0.8);
    },
    curtain() { // the event's curtains open: heavy cloth to both sides and a magic shimmer
      const m = mix(2);
      put(m, gust(0.7, 300, 1700, 600, 0.55, 2160, 0.9), 0);
      put(m, gust(0.75, 500, 2400, 800, 0.35, 2161, 1.1), 0.18);
      ["A5", "C6", "E6", "G6", "B6", "D7"].forEach((n, i) => put(m, glock(n, 0.7, 0.13), 0.45 + i * 0.07));
      ["A4", "E5", "B5"].forEach((n) => put(m, ep(n, 1.2, 0.1), 0.45));
      return finish(verb(m, { wet: 0.26, tail: 0.8 }), 0.8);
    },
    door() { // two wooden leaves open: a short creak and a knock
      const m = mix(0.9);
      put(m, wood(640, 0.6, 2170), 0);
      put(m, filt(osc({ type: "saw", f: 170, f2: 290, glide: 0.32, dur: 0.34, a: 0.04, r: 0.08, vol: 0.2, trem: 0.7, tremRate: 34 }), "bandpass", (t) => 700 + 1500 * t, 3), 0.03);
      put(m, gust(0.36, 250, 900, 400, 0.3, 2171, 1), 0.03);
      put(m, tom(115, 0.55, 2172), 0.36);
      put(m, wood(420, 0.5, 2173), 0.36);
      return finish(verb(m, { wet: 0.16, tail: 0.4 }), 0.8);
    },
    minion() { // the boss (or its minion) jumps out of the door: a boing and a dark grin
      const m = mix(1.5);
      put(m, osc({ f: 130, f2: 430, glide: 0.14, dur: 0.24, a: 0.004, r: 0.1, vol: 0.4, vib: 0.08, vibRate: 22 }), 0);
      put(m, tom(95, 0.7, 2180), 0.16);
      ["A3", "C4", "Eb4"].forEach((n, i) => put(m, marimba(n, 0.5, 0.45), 0.16 + i * 0.09));
      put(m, gong("A2", 1.1, 0.24), 0.34);
      return finish(verb(m, { wet: 0.24, tail: 0.7 }), 0.85);
    },
    hammer() { // the blacksmith's hammer on the anvil (one hit)
      const m = mix(0.7);
      put(m, tom(180, 0.4, 2190), 0);
      [2093, 3322, 4710, 6240].forEach((f, i) => put(m, osc({ f, dur: 0.5, a: 0.001, d: 0.16 - i * 0.03, vol: 0.22 - i * 0.04 }), 0));
      put(m, filt(osc({ type: "noise", dur: 0.05, a: 0.0005, d: 0.012, vol: 0.6, seed: 2191 }), "highpass", () => 3500, 1), 0);
      return finish(verb(m, { wet: 0.14, tail: 0.35 }), 0.75);
    },
    chest() { // the mysterious chest shakes (1,4 s) and its lid pops
      const m = mix(1.9);
      const R = rng(2200);
      for (let i = 0; i < 12; i++) {
        const t = i * 0.112;
        put(m, wood(i % 2 ? 760 : 560, 0.3 + i * 0.025, 2201 + i), t);
        put(m, glock(pentaC[8 + Math.floor(R() * 5)], 0.12, 0.05 + i * 0.004), t + 0.03);
      }
      put(m, riser(0.6, 0.14, 2215), 0.78);
      put(m, pop(260, 1250, 0.6), 1.39);
      put(m, tom(140, 0.5, 2216), 1.39);
      return finish(verb(m, { wet: 0.14, tail: 0.4 }), 0.8);
    },
    levelFill() { // INFINITO's map: the level just played fills up and pops
      const m = mix(1.1);
      ["C5", "E5", "G5", "C6"].forEach((n, i) => put(m, marimba(n, 0.25, 0.24 + i * 0.03), i * 0.1));
      put(m, pop(420, 1300, 0.4), 0.46);
      put(m, marimba("E6", 0.5, 0.42), 0.46);
      put(m, bell("C7", 0.7, 0.14), 0.48);
      return finish(verb(m, { wet: 0.15, tail: 0.4 }), 0.8);
    },
    mapWalk() { // INFINITO, the walk to the next level: soft steps, and its sign (1.46 s)
      const m = mix(2.6);
      put(m, gust(1.5, 220, 900, 420, 0.2, 2230, 0.9), 0);
      ["G4", "A4", "C5", "D5"].forEach((n, i) => put(m, marimba(n, 0.45, 0.24), 0.3 + i * 0.29));
      ["C4", "G4"].forEach((n) => put(m, ep(n, 1, 0.14), 1.46));
      put(m, marimba("G5", 0.6, 0.3), 1.46);
      put(m, bell("C6", 0.9, 0.1), 1.5);
      return finish(verb(m, { wet: 0.2, tail: 0.5 }), 0.72);
    },
    vortex() { // INFINITO's map: an era's threshold, its vortex spins and bursts
      const m = mix(2.2);
      put(m, osc({ f: 160, f2: 900, glide: 0.5, dur: 0.56, a: 0.12, r: 0.08, vol: 0.2, vib: 0.06, vibRate: 13 }), 0);
      put(m, gust(0.62, 260, 2600, 1800, 0.5, 2240, 1.6), 0);
      put(m, impact(0.4), 0.5);
      ["C6", "E6", "G6", "D7"].forEach((n) => put(m, bell(n, 1.3, 0.13), 0.5));
      for (let i = 0; i < 9; i++) put(m, glock(pentaC[12 - i], 0.4, 0.11), 0.56 + i * 0.05);
      return finish(verb(m, { wet: 0.26, tail: 0.8 }), 0.82);
    },
    eraCross() { // INFINITO, a new era: a calm walk into its land, and its sign (2.6 s)
      const m = mix(5);
      put(m, gust(2.8, 180, 900, 420, 0.24, 2250, 0.9), 0);
      ["C4", "E4", "G4", "A4", "C5", "D5"].forEach((n, i) => put(m, marimba(n, 0.6, 0.2 + i * 0.015), 0.5 + i * 0.34));
      ["C3", "G3", "C4", "E4"].forEach((n) => put(m, ep(n, 2.2, 0.17), 2.6));
      put(m, gong("C3", 2, 0.2), 2.6);
      ["E5", "G5", "C6"].forEach((n, i) => put(m, bell(n, 1.7, 0.15), 2.62 + i * 0.16));
      ["G5", "C6", "E6"].forEach((n, i) => put(m, glock(n, 0.9, 0.08), 3.1 + i * 0.14));
      return finish(verb(m, { wet: 0.3, tail: 1.2 }), 0.72);
    },
  });

  const PACKS = { arcade, caramelo, neon };
  const SOUNDS = ["hit", "shuffle", "goal", "reveal", "end", "countdown", "win", "gameover", "music"];
  const cache = new Map();
  /** Renders (once) one sound of one pack: a mono Float32Array at SR */
  function render(pack, sound) {
    const key = pack + ":" + sound;
    if (!cache.has(key)) cache.set(key, PACKS[pack][sound]());
    return cache.get(key);
  }

  const api = { SR, PACKS, SOUNDS, render };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LexioSynth = api;
})(typeof self !== "undefined" ? self : this);
