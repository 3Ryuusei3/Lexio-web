// Words that are not in the game yet but would give more options in a round:
//  - as a board word (base): with the letters of the word, the game dictionary already
//    forms a good board (12–22 words, like the infinite mode's BoardSpec.wordCount);
//  - as a word to find (guess): it can be formed on boards the game already plays.
// Candidates: the Woting poll 3 export (woting-poll3.json, never voted) plus every word
// of the full dictionary (words1.json) that fits on some current board, except the ones
// already voted out in poll 1 (in words.json but in none of today's lists).
//
// Each word then gets a suggested difficulty from a logistic regression trained on
// today's lists (easy / medium only / hard only). Features: letter n-grams, prefixes and
// suffixes, length, rare letters, the basic vocabulary list (words3.json) and the
// difficulty of the words sharing its stem. Held-out test (5,000 words): 77 % right;
// with confidence ≥ 0.9, 91 % right (easy ≥ 0.9: 92 %). Review before adding.
// A word only counts if it helps in the lists it would join (easy → all three,
// medium → medium and hard, hard → hard).
//
// Usage: node src/scripts/findCandidateWords.cjs
// Output: generated-candidate-words.json
const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, '../data');
const BOARD_MIN = 12;
const BOARD_MAX = 22;
const VALID = /^[a-zñ]{4,9}$/;
const LEVELS = ['easy', 'medium', 'hard'];
const JOINS = { easy: LEVELS, medium: ['medium', 'hard'], hard: ['hard'] };
const BUCKETS = [
  ['sure', 0.9],
  ['likely', 0.6],
  ['doubtful', 0],
];

const load = (file) => {
  const d = require(file);
  return [...new Set(Array.isArray(d) ? d : d.words)].filter((w) => VALID.test(w));
};
const sig = (w) => w.split('').sort().join('');

// Distinct sorted sub-multisets (length ≥ 4) of a word, itself included
const subSigs = (w) => {
  const l = sig(w).split('');
  const n = l.length;
  const seen = new Set();
  for (let mask = 1; mask < 1 << n; mask++) {
    let s = '';
    for (let i = 0; i < n; i++) if (mask & (1 << i)) s += l[i];
    if (s.length >= 4) seen.add(s);
  }
  return seen;
};

// --- Dictionaries and boards ------------------------------------------------------------
const poll3 = new Set(load(path.join(__dirname, 'woting-poll3.json')));
const full = load(path.join(DATA, 'words1.json'));
const basic = new Set(load(path.join(DATA, 'words3.json')));

const dicts = {};
for (const diff of LEVELS) {
  const words = load(path.join(DATA, `${diff}.json`));
  const set = new Set(words);
  const bySig = new Map();
  for (const w of words) bySig.set(sig(w), (bySig.get(sig(w)) || 0) + 1);
  const boardSize = (w) => {
    let c = 0;
    for (const s of subSigs(w)) c += bySig.get(s) || 0;
    return c;
  };
  // Sub-signatures of the boards the game can play now → how many of them
  const playable = new Map();
  const anyBoard = new Set();
  for (const w of words) {
    const subs = subSigs(w);
    const size = boardSize(w);
    for (const s of subs) {
      anyBoard.add(s);
      if (size >= BOARD_MIN && size <= BOARD_MAX) playable.set(s, (playable.get(s) || 0) + 1);
    }
  }
  dicts[diff] = { set, boardSize, playable, anyBoard };
}

// --- Difficulty classifier (multinomial logistic regression) ----------------------------
const levelIndex = (w) => LEVELS.findIndex((d) => dicts[d].set.has(w));
const training = [...dicts.hard.set];

// Difficulty counts of the words sharing each prefix (stem family)
const family = new Map();
for (const w of training) {
  const c = levelIndex(w);
  for (let k = 3; k <= w.length; k++) {
    const p = w.slice(0, k);
    if (!family.has(p)) family.set(p, [0, 0, 0]);
    family.get(p)[c]++;
  }
}

const RARE = new Set('kwxyzjñqh');
const features = (w) => {
  const f = [`len${w.length}`];
  const s = `^${w}$`;
  for (let n = 1; n <= 4; n++) for (let i = 0; i + n <= s.length; i++) f.push(`${n}:${s.slice(i, i + n)}`);
  for (let k = 1; k <= 5 && k < w.length; k++) f.push(`suf:${w.slice(-k)}`);
  for (let k = 2; k <= 4; k++) f.push(`pre:${w.slice(0, k)}`);
  // Family of the stem without its last 1–4 letters (the word itself not counted)
  const self = levelIndex(w);
  for (let cut = 1; cut <= 4; cut++) {
    const k = w.length - cut;
    if (k < 3) continue;
    const a = (family.get(w.slice(0, k)) || [0, 0, 0]).slice();
    if (self >= 0) a[self]--;
    const t = a[0] + a[1] + a[2];
    f.push(`fam${cut}:t${Math.min(t, 4)}`);
    if (t) {
      f.push(`fam${cut}:d${a.indexOf(Math.max(...a))}:${Math.min(t, 3)}`);
      f.push(`fam${cut}:e${Math.round((a[0] / t) * 4)}`);
    }
  }
  if (basic.has(w)) f.push('basic');
  let rare = 0;
  for (const ch of w) if (RARE.has(ch)) rare++;
  f.push(`rare${Math.min(rare, 2)}`);
  return f;
};

const softmax = (sc) => {
  const max = Math.max(...sc);
  const e = sc.map((x) => Math.exp(x - max));
  const z = e.reduce((a, b) => a + b);
  return e.map((x) => x / z);
};

const classifier = (() => {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const weights = new Map();
  const weightsOf = (f) => {
    if (!weights.has(f)) weights.set(f, [0, 0, 0]);
    return weights.get(f);
  };
  const X = training.map(features);
  const Y = training.map(levelIndex);
  const order = training.map((_, i) => i);
  const EPOCHS = 15;
  const RATE = 0.1;
  const L2 = 1e-5;
  for (let ep = 0; ep < EPOCHS; ep++) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const eta = RATE / (1 + ep);
    for (const i of order) {
      const ws = X[i].map(weightsOf);
      const sc = [0, 0, 0];
      for (const a of ws) for (let c = 0; c < 3; c++) sc[c] += a[c];
      const p = softmax(sc);
      for (const a of ws)
        for (let c = 0; c < 3; c++) a[c] -= eta * (p[c] - (c === Y[i] ? 1 : 0) + L2 * a[c]);
    }
  }
  return (w) => {
    const sc = [0, 0, 0];
    for (const f of features(w)) {
      const a = weights.get(f);
      if (a) for (let c = 0; c < 3; c++) sc[c] += a[c];
    }
    return softmax(sc);
  };
})();

// --- Candidates ---------------------------------------------------------------------------
const hard = dicts.hard;
const votedOut = new Set(load(path.join(DATA, 'words.json')).filter((w) => !hard.set.has(w)));
const candidates = full.filter(
  (w) => !hard.set.has(w) && !votedOut.has(w) && (poll3.has(w) || hard.anyBoard.has(sig(w))),
);

const rows = [];
for (const word of candidates) {
  const p = classifier(word);
  const li = p.indexOf(Math.max(...p));
  const level = LEVELS[li];
  const row = { word, conf: Math.round(p[li] * 100) / 100, level };
  // Only the lists the word would join
  for (const diff of JOINS[level]) {
    const size = dicts[diff].boardSize(word) + 1; // + the word itself
    if (size >= BOARD_MIN && size <= BOARD_MAX) (row.boards ||= {})[diff] = size;
    const boards = dicts[diff].playable.get(sig(word)) || 0;
    if (boards) (row.inBoards ||= {})[diff] = boards;
  }
  if (!poll3.has(word)) row.notInPoll3 = true;
  if (row.boards || row.inBoards) rows.push(row);
}

// --- Output: by difficulty, then by confidence ------------------------------------------
const byLevel = {};
for (const level of LEVELS) {
  const mine = rows
    .filter((r) => r.level === level)
    .sort((a, b) => b.conf - a.conf || a.word.localeCompare(b.word));
  byLevel[level] = {};
  let rest = mine;
  for (const [bucket, min] of BUCKETS) {
    byLevel[level][bucket] = rest.filter((r) => r.conf >= min).map(({ level: _l, ...r }) => r);
    rest = rest.filter((r) => r.conf < min);
  }
}

const summary = {
  total: rows.length,
  ...Object.fromEntries(
    LEVELS.map((l) => [l, Object.fromEntries(BUCKETS.map(([b]) => [b, byLevel[l][b].length]))]),
  ),
};

const legend = {
  levels: 'easy = ESTÁNDAR, medium = DIFÍCIL, hard = EXPERTO (suggested by the model)',
  buckets: 'sure: conf ≥ 0.9 (≈91 % right) · likely: 0.6–0.9 · doubtful: < 0.6',
  word: 'not in the game yet; from Woting poll 3 unless notInPoll3',
  conf: 'model confidence in that difficulty (0–1)',
  boards: 'as a board word: size of the new board in each list it would join (12–22)',
  inBoards: 'as a word to find: how many current playable boards would include it',
};

// One word per line so the file is easy to read
const indent = (obj) => JSON.stringify(obj, null, 2).replace(/\n/g, '\n  ');
const lines = ['{', `  "legend": ${indent(legend)},`, `  "summary": ${indent(summary)},`];
LEVELS.forEach((level, li) => {
  lines.push(`  "${level}": {`);
  BUCKETS.forEach(([bucket], bi) => {
    const items = byLevel[level][bucket];
    const comma = bi < BUCKETS.length - 1 ? ',' : '';
    if (!items.length) return lines.push(`    "${bucket}": []${comma}`);
    lines.push(`    "${bucket}": [`);
    items.forEach((r, i) => lines.push(`      ${JSON.stringify(r)}${i < items.length - 1 ? ',' : ''}`));
    lines.push(`    ]${comma}`);
  });
  lines.push(`  }${li < LEVELS.length - 1 ? ',' : ''}`);
});
lines.push('}');

const out = path.join(__dirname, 'generated-candidate-words.json');
fs.writeFileSync(out, `${lines.join('\n')}\n`, 'utf8');
console.log(JSON.stringify(summary, null, 2));
console.log(`→ ${out}`);
