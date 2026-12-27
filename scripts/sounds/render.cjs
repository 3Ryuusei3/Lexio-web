/*
 * Writes the game's sounds (CARAMELO pack of synth.cjs) as mp3 files in
 * src/assets/sounds. Needs lame (brew install lame).
 *   node scripts/sounds/render.cjs          all of them
 *   node scripts/sounds/render.cjs hit win  only these files
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const S = require("./synth.cjs");

/** file name (without .mp3) → sound of the caramelo pack */
const FILES = {
  // the ones that were already there
  hit: "hit",
  shuffle: "air1",
  countdown: "countdown",
  goal: "goal",
  reveal: "reveal",
  end: "end",
  win: "win",
  gameover: "gameover",
  background: "bg1",
  // music of the rounds and between them: a tune per mode, four layers each
  ...Object.fromEntries(
    ["pulso", "salto", "doble", "asalto", "verbena"].flatMap((tune) => [0, 1, 2, 3].map((i) => [`music-${tune}-${i}`, `${tune}${i}`])),
  ),
  // new
  "tick-soft": "tickSoft",
  wrong: "wrong",
  repeat: "repeat",
  streak: "streak",
  "gold-hints": "goldHints",
  era: "era",
  "mode-arcade": "modeArcade",
  "mode-classic": "modeClassic",
  "mode-daily": "modeDaily",
  "mode-babel": "modeBabel",
  "mode-fiesta": "modeFiesta",
  climb: "climb",
  card: "card",
  coin: "coin",
  buy: "buy",
  elite: "elite",
  "elite-win": "eliteWin",
  "boss-intro": "bossIntro",
  "boss-hit": "bossHit",
  "boss-phase": "bossPhase",
  "boss-down": "bossDown",
  join: "join",
  roulette: "roulette",
  "roulette-stop": "rouletteStop",
  go: "go",
  right: "right",
  miss: "miss",
  "life-lost": "lifeLost",
  "speed-up": "speedUp",
  tick: "tick",
  boom: "boom",
  points: "points",
  podium: "podium",
  // small UI sounds
  pick: "pick",
  howto: "howto",
  step: "step",
  "howto-done": "howtoDone",
  // round points
  tally: "tally",
  "tally-total": "tallyTotal",
  // SÚPER LEXIO
  "super-lexio": "superLexio",
  // the big signs (ScreenSign)
  sign: "sign",
  // what moves between BABEL's floors and INFINITO's levels
  storey: "storey",
  "floor-won": "floorWon",
  arrive: "arrive",
  awning: "awning",
  curtain: "curtain",
  door: "door",
  minion: "minion",
  hammer: "hammer",
  chest: "chest",
  "level-fill": "levelFill",
  "map-walk": "mapWalk",
  vortex: "vortex",
  "era-cross": "eraCross",
};
// Loops: no encoder gap matters less (they loop through Web Audio), but keep
// them a bit smaller
const LOOPS = new Set(["background", "tick", ...Object.keys(FILES).filter((f) => f.startsWith("music-"))]);

function wav(x) {
  const n = x.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(S.SR, 24);
  buf.writeUInt32LE(S.SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), 44 + i * 2);
  return buf;
}

const out = path.join(__dirname, "../../src/assets/sounds");
fs.mkdirSync(out, { recursive: true });
const only = process.argv.slice(2);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lexio-sfx-"));
let total = 0;
for (const [file, sound] of Object.entries(FILES)) {
  if (only.length && !only.includes(file)) continue;
  const x = S.render("caramelo", sound);
  const w = path.join(tmp, file + ".wav");
  const m = path.join(out, file + ".mp3");
  fs.writeFileSync(w, wav(x));
  // Small files (the whole app is saved on the phone, see public/sw.js):
  // loops at 48 kbps / 32 kHz (synth sounds have little above 16 kHz),
  // short sounds at 64 kbps
  const quality = LOOPS.has(file) ? ["-b", "48", "--resample", "32"] : ["-b", "64"];
  execFileSync("lame", ["--quiet", "-m", "m", ...quality, w, m]);
  const kb = fs.statSync(m).size / 1024;
  total += kb;
  console.log(file.padEnd(14), (x.length / S.SR).toFixed(2).padStart(6) + " s", kb.toFixed(0).padStart(5) + " KB");
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log("total", total.toFixed(0), "KB");
