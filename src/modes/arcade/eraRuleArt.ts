/**
 * INFINITO: a small drawing for each of the era's rules, 120×72, that tells
 * it at a glance (chosen by the user in December 2026): it plays once and
 * stays put. Strings of SVG, like the pages' backgrounds (src/scenes/);
 * `.a` pieces move, with their keyframe in --n, how long in --t and when in
 * --d (eraRuleArt.scss). Drawn by components/arcade/EraRuleArt.
 */
import type { EraRuleId } from "./eraRules";

// The letters look as in the game, measured there (asked for by the user:
// with a thick border they were somebody else's): `tile`, the board's, round
// and with its drop; the words' cells, square, thin and almost touching
/** A letter of the board */
const tile = (x: number, y: number, l: string, c = "#fff6dc", s = 23) =>
  `<g><rect x="${x}" y="${y + s * 0.09}" width="${s}" height="${s}" rx="${s * 0.25}" fill="#24004a" stroke="#24004a" stroke-width="1.5"/><rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${s * 0.25}" fill="${c}" stroke="#24004a" stroke-width="1.5"/><text x="${x + s / 2}" y="${y + s * 0.54}" font-size="${s * 0.7}" fill="#24004a">${l}</text></g>`;
const cell = (x: number, y: number, fill: string, stroke: string, s = 23) =>
  `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${s * 0.11}" fill="${fill}" stroke="${stroke}" stroke-width="1.25"/>`;
/** A letter of a word, still to be found */
const empty = (x: number, y: number, s?: number) => cell(x, y, "#360170", "#5a1e9a", s);
/** The four of a word (where each `hint` goes) */
const [C1, C2, C3, C4] = [11, 36, 61, 86];
const word = () => [C1, C2, C3, C4].map((x) => empty(x, 25)).join("");
/** A hint falling into its place */
const hint = (x: number, l: string, d: number, n = "in") =>
  `<g class="a" style="--n:rule-${n};--d:${d}s">${cell(x, 25, "#c39bff", "#24004a")}<text x="${x + 11.5}" y="37.5" font-size="15" fill="#24004a">${l}</text></g>`;
/** The level's clock */
const clock = (x: number, y: number, l: string, r = 26) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff6dc" stroke="#24004a" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${r-4}" fill="none" stroke="#1dffee" stroke-width="4"/><text x="${x}" y="${y+2}" font-size="24" fill="#24004a">${l}</text>`;
/** The X of the LEXIO sign on its tile (assets/lexio-logo.svg) */
const lexioX = (x: number, y: number) =>
  `<g>${tile(x, y, "", undefined, 28)}<path d="M${x + 9} ${y + 8}l10 12M${x + 19} ${y + 8}l-10 12" stroke="#24004a" stroke-width="9" stroke-linecap="round"/><path d="M${x + 9} ${y + 8}l10 12M${x + 19} ${y + 8}l-10 12" stroke="#ffcc1f" stroke-width="5.5" stroke-linecap="round"/></g>`;
/** What changes, in big */
const big = (x: number, y: number, l: string, c: string, n: string, d: number, s = 20) =>
  `<text class="a" style="--n:rule-${n};--d:${d}s" x="${x}" y="${y}" font-size="${s}" fill="${c}" stroke="#24004a" stroke-width="4" paint-order="stroke">${l}</text>`;
/** The LEXIO bar, empty */
const track = (x: number, w: number, y = 30) =>
  `<rect x="${x}" y="${y}" width="${w}" height="14" rx="7" fill="#1c0045" stroke="#24004a" stroke-width="2"/>`;
/** What fills it */
const bar = (x: number, w: number, st: string, y = 30, c = "#ffcc1f") =>
  `<rect class="a" style="transform-origin:0 50%;${st}" x="${x}" y="${y}" width="${w}" height="14" rx="7" fill="${c}" stroke="#24004a" stroke-width="2"/>`;
/** The goal on its scale, going up or down */
const gauge = (to: number, l: string, c: string) =>
  `<rect x="40" y="8" width="20" height="56" rx="6" fill="#1c0045" stroke="#24004a" stroke-width="2"/><rect x="41" y="44" width="18" height="19" rx="5" fill="#ffcc1f"/><g class="a" style="--n:rule-ty;--t:.5s;--to:${to}px"><path d="M34 34h32" stroke="${c}" stroke-width="5" stroke-linecap="round"/><path d="M34 34l-9-6v12z" fill="${c}"/></g>${big(88,36,l,c,"in",1)}`;
/** Crossed out */
const cross = (d: number, x = 60, y = 36, s = 20) =>
  `<path class="a" style="--n:rule-in;--d:${d}s" d="M${x-s} ${y-s}l${2*s} ${2*s}M${x+s} ${y-s}l${-2*s} ${2*s}" stroke="#f85091" stroke-width="7" stroke-linecap="round"/>`;

/** (`same`: the only word in them) */
const ART: Record<EraRuleId, (same: string) => string> = {
  goldTile: () =>
    tile(18,25,"M")+tile(48,25,"E")+tile(78,25,"S")+`<g class="a" style="--n:rule-in"><rect x="46.5" y="23.5" width="26" height="26" rx="7" fill="none" stroke="#24004a" stroke-width="1.5"/><rect x="48" y="25" width="23" height="23" rx="5.75" fill="none" stroke="#ffcc1f" stroke-width="2"/><g transform="rotate(-6 49 25)"><rect x="43.5" y="19.5" width="11" height="11" rx="3" fill="#ffcc1f" stroke="#24004a" stroke-width="1.25"/><text x="49" y="25.3" font-size="8" fill="#24004a">X</text></g></g>`+big(88,13,"×2","#ffcc1f","in",1),
  spyglass: () =>
    word()+hint(C1,"P",0.7)+hint(C4,"A",1.2)+`<g class="a" style="--n:rule-tx;--t:.8s;--d:.5s;--to:75px"><path d="M12 51l-5 7.2" stroke="#24004a" stroke-width="9.5" stroke-linecap="round"/><path d="M12 51l-5 7.2" stroke="#ff9d3d" stroke-width="6" stroke-linecap="round"/><circle cx="22.5" cy="36.5" r="17.5" fill="#1dffee" fill-opacity=".1" stroke="#24004a" stroke-width="7.5"/><circle cx="22.5" cy="36.5" r="17.5" fill="none" stroke="#ffcc1f" stroke-width="4.25"/></g>`,
  safeClock: () =>
    clock(32, 36, "80")+big(90,37,"−1 s","#ff7aac","in",0.5,22)+`<path class="a" style="transform-origin:0 50%;--n:rule-wx;--t:.3s;--d:1.1s" d="M66 37h48" stroke="#1ae940" stroke-width="6" stroke-linecap="round"/><g class="a" style="--n:rule-in;--d:1.4s"><circle cx="50" cy="55" r="12" fill="#1ae940" stroke="#24004a" stroke-width="2"/><path d="M44.5 55.5l4 4 7-8" fill="none" stroke="#24004a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></g>`,
  lowAim: () =>
    gauge(12,"−5","#1ae940"),
  quickHints: () =>
    word()+hint(C1,"C",0.5)+hint(C3,"S",0.8)+hint(C2,"A",1.1)+hint(C4,"A",1.4),
  secondFill: (same) =>
    track(14,92)+bar(14,92,"--n:rule-fillbar;--t:1.6s;--d:.4s")+big(60,60,same,"#1ae940","up",1.7,14),
  longLexio: () =>
    track(14,92,38)+bar(14,92,"--n:rule-wx;--from:.5;--t:.8s",38,"#ff9d3d")+`<g class="a" style="--n:rule-jig;--d:.6s">${lexioX(18,4)}</g>`+big(82,20,"24 s","#ffcc1f","in",1.2,20),
  perfectBonus: () =>
    `<text x="34" y="38" font-size="22" fill="#fff6dc">90 %</text><path class="a" style="--n:rule-in;--t:.5s;--d:.7s" d="M84 12l7 15 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2z" fill="#ffcc1f" stroke="#24004a" stroke-width="2"/>`,
  longCombo: () =>
    track(14,92,40)+bar(14,92,"--n:rule-wx;--from:.6;--t:.6s",40,"#1dffee")+`<text class="a" style="--n:rule-out;--t:.2s" x="60" y="20" font-size="20" fill="#c9b8ea">5 s</text>`+big(60,20,"8 s","#1dffee","in",0.8,24),
  goldenWords: () =>
    [5,27,49].map((y,i)=>[0,1,2,3,4].map(k=>empty(20.5+k*16,y,15)).join("")+`<rect class="a" style="--n:rule-in;--d:${.5+i*.3}s" x="18.5" y="${y-2}" width="83" height="19" rx="3.5" fill="none" stroke="#ffcc1f" stroke-width="2.5"/>`).join(""),
  spareTime: () =>
    clock(32,36,"80")+big(90,37,"+8 s","#1ae940","in",0.7,22),
  nervousShuffle: () =>
    `<g class="a" style="--n:rule-tx;--to:60px;--t:.35s">${tile(18,25,"M")}</g><g class="a" style="--n:rule-jig;--t:.5s">${tile(48,25,"E")}</g><g class="a" style="--n:rule-tx;--to:-60px;--t:.35s">${tile(78,25,"S")}</g>`,
  highThreshold: () =>
    gauge(-20,"+12","#ff7aac"),
  heavyBar: () =>
    `<g>${bar(14,92,"--n:rule-wx;--from:.75;--d:.8s",46,"#1c0045")}</g><rect x="15" y="47" width="42" height="12" rx="6" fill="#ffcc1f"/><path class="a" style="--n:rule-down;--d:.45s" d="M48 14a8 8 0 1 1 16 0h8l8 28H32l8-28z" fill="#ff7aac" stroke="#24004a" stroke-width="2"/>`,
  noHints: () =>
    word()+hint(C1,"C",0.5,"out")+hint(C3,"S",0.8,"out")+hint(C4,"A",1.1,"out"),
  glass: () =>
    tile(16,18,"A",undefined,34)+`<path class="a" style="--n:rule-in;--t:.15s;--d:.7s" d="M38 18l-7 13 9 6-8 15M40 37l10 4M31 31l-15-4" fill="none" stroke="#24004a" stroke-width="1.75" stroke-linejoin="round"/>`+big(86,37,"−1 s","#ff7aac","down",0.9,22),
  stubborn: () =>
    tile(48,24,"R",undefined,26)+`<g class="a" style="--n:rule-out;--d:1.9s"><g class="a" style="--n:rule-jig;--t:.9s;--d:.6s">${tile(48,24,"?","#f85091",26)}</g></g>`,
  noTip: () =>
    clock(32,36,"20")+`<text x="90" y="37" font-size="22" fill="#ffcc1f">+40</text>`+cross(0.8,90,36,17),
  shortCombo: () =>
    track(14,92,40)+`<g class="a" style="transform-origin:0 50%;--n:rule-sh;--t:.5s"><rect x="14" y="40" width="92" height="14" rx="7" fill="#f85091" stroke="#24004a" stroke-width="2"/></g><text class="a" style="--n:rule-out;--t:.2s" x="60" y="20" font-size="20" fill="#c9b8ea">5 s</text>`+big(60,20,"4 s","#ff7aac","in",0.8,24),
};

/** Its drawing, starting `delay` seconds later */
export const eraRuleArt = (id: EraRuleId, same: string, delay = 0) =>
  ART[id](same)
    .replace(/--d:([\d.]+)s/g, (_, d) => `--d:${(Number(d) + delay).toFixed(2)}s`)
    // (the ones with no time of their own)
    .replace(/class="a" style="(?![^"]*--d:)/g, `class="a" style="--d:${(0.6 + delay).toFixed(2)}s;`);
