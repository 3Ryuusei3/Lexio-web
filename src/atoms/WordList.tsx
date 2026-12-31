import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import Word from "../types/Word";
import i18n from "i18next";
import { fmtMultiplier } from "../modes/arcade/lexio";
import hitSound from "../assets/sounds/hit.mp3";
import useGameFields from "../store/useGameFields";
import Mechanics from "../types/Mechanics";
import useMobileLayout from "../hooks/useMobileLayout";
import { playSound, preloadSound } from "../utils/sound";
import { WORDLIST_COLUMNS, wordColumn } from "../utils/wordColumns";
import { useFlying } from "../utils/answerFx";

interface WordListProps {
  words: Word[];
  playerName: string;
  percentage: number;
  gameMechanics: Mechanics;
  SHOW_LETTERS_PERCENTAGE: number;
  /** Alone, desktop: the points of each word found ("+12"), at its left */
  wordPoints?: (word: string) => number;
  /** Rooms: who found each word (off: everyone has their own board, as
   *  alone: SPRINT's VERSUS) */
  names?: boolean;
  /** BABEL Lupa: words shown before being found */
  revealedWords?: string[];
  /** BABEL Pista: the word whose first letter shows */
  hintWord?: string | null;
  /** How many of its first letters (Pista mejorada: 2) */
  hintLetters?: number;
  /** BABEL cards: words under this length score nothing (Lengua larga);
   *  4-letter / 6+ words worth more (Cortitas / Larguísimas) */
  minScoringLength?: number;
  bonusShort?: boolean;
  bonusLong?: boolean;
  /** RELÁMPAGO, after the blackout: this letter's cells stay dark */
  struckLetter?: string | null;
  /** INFINITO arcade: letters shown in words not found yet */
  hints?: { word: string; index: number }[];
  /** INFINITO arcade: words found in MODO LEXIO, with their multiplier */
  lexioWords?: Record<string, number>;
  /** The LEXIO step each was found in (2 SÚPER, 3 HIPER): its look */
  lexioTiers?: Record<string, number>;
  /** BABEL, an elite's fog: the last N columns hide their words' lengths
   *  (a list: exactly those columns, Silencio) */
  fogColumns?: number | number[];
  /** El Camaleón: the lengths that don't count now (its rows, dimmed) */
  offLengths?: number[];
  /** El Murciélago hangs: these words' letters are upside down */
  upsideWords?: string[];
  /** BABEL Regalo inesperado: letters still wrapped (a tap opens them) */
  wrapped?: { word: string; index: number; left?: number; taps?: number }[];
  onUnwrap?: (word: string, index: number) => void;
  /** FIESTA's main screen: 1 to 3 columns, whichever gives the biggest tiles
   *  in the room the list has (its height comes from the layout) */
  fill?: boolean;
  /** …with this instead of the finder's name (their tile) */
  finder?: (word: string) => React.ReactNode;
}

type WordListViewProps = Omit<
  WordListProps,
  "percentage" | "gameMechanics" | "SHOW_LETTERS_PERCENTAGE"
> & {
  /** 1ª LETRA, until it is revealed: only each word's first letter shows */
  covered: boolean;
};

function WordListView({
  words: board,
  playerName,
  covered,
  wordPoints,
  names = true,
  revealedWords,
  hintWord,
  hintLetters = 1,
  minScoringLength = 0,
  bonusShort = false,
  bonusLong = false,
  struckLetter = null,
  hints,
  lexioWords,
  lexioTiers,
  fogColumns = 0,
  offLengths,
  upsideWords,
  wrapped,
  onUnwrap,
  fill = false,
  finder,
}: WordListViewProps) {
  const { players, role, volume, hostPlays } = useGameFields("players", "role", "volume", "hostPlays");
  // Regalo inesperado: a wrapped letter on a word still to find (never in
  // the fog, never on a letter already shown)
  const wrapAt = (wordObj: Word, row: number, letterIndex: number) =>
    !wrapped?.length ||
    wordObj.guessed ||
    rowFogged(row, wordObj.word) ||
    hints?.some((h) => h.word === wordObj.word && h.index === letterIndex)
      ? undefined
      : wrapped.find((h) => h.word === wordObj.word && h.index === letterIndex);
  const prevGuessedCountRef = useRef<number>(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!audioRef.current) audioRef.current = new Audio(hitSound);
    preloadSound(hitSound);
  }, []);

  useEffect(() => {
    const guessedCount = board.filter((w) => w.guessed).length;
    if (guessedCount > prevGuessedCountRef.current) {
      const effectiveVol = players === "multi" && role === "player" ? 0 : volume;
      if (audioRef.current) {
        audioRef.current.volume = effectiveVol;
        if (effectiveVol > 0) {
          audioRef.current.currentTime = 0;
          playSound(audioRef.current);
        }
      }
    }
    prevGuessedCountRef.current = guessedCount;
  }, [board, players, role, volume]);
  // (a word on its way from the field: found once it lands)
  const flying = useFlying((s) => s.words);
  const words = useMemo(
    () => (flying.length ? board.map((w) => (flying.includes(w.word) ? { ...w, guessed: false } : w)) : board),
    [board, flying],
  );
  const wordRefs = useRef<(HTMLLIElement | null)[]>([]);
  // Pista: the longest word's first letters, and the first letter of every
  // other word that starts the same
  const peekCount = (w: string) =>
    hintLetters > 0 && hintWord ? (w === hintWord ? hintLetters : w[0] === hintWord[0] ? 1 : 0) : 0;
  // Fog by parts (an elite's, Silencio mejorado): thirds of the list (the
  // first: the shortest words), whatever columns the screen draws; on three
  // columns each third is a column
  const inFog = (index: number) => {
    const third = wordColumn(index, words.length);
    return Array.isArray(fogColumns)
      ? fogColumns.includes(third)
      : fogColumns > 0 && third >= WORDLIST_COLUMNS - fogColumns;
  };
  // Its rows are clouds: no hint letter on them (the Lupa's and the Pista's
  // words show)
  const rowFogged = (index: number, word: string) =>
    !revealedWords?.includes(word) &&
    peekCount(word) === 0 &&
    inFog(index);
  // BABEL, Ladrón: a word written again lights up for a moment
  const [back, setBack] = useState<string[]>([]);
  const stolenRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const now = new Set(words.filter((w) => w.stolen).map((w) => w.word));
    const recovered = [...stolenRef.current].filter(
      (w) => !now.has(w) && words.some((x) => x.word === w && x.guessed),
    );
    stolenRef.current = now;
    if (recovered.length === 0) return;
    setBack((b) => [...b, ...recovered]);
    const id = setTimeout(() => setBack((b) => b.filter((w) => !recovered.includes(w))), 1200);
    return () => clearTimeout(id);
  }, [words]);
  // Layout (phones and narrow windows): no names on the rows
  const isMobile = useMobileLayout();
  // 3 equal columns; the phone game (body.kb-reserve) uses 2 when its tiles
  // come out bigger that way, and gives each column the width its longest
  // word needs (the first, with the short words, narrower; the last one
  // wider), so the tiles are as big as the list's width allows. Decided by
  // the list's size and its words only, never by what is found: the board
  // never reflows while playing.
  const listRef = useRef<HTMLUListElement | null>(null);
  const wordsKey = words.map((w) => w.word).join(",");
  const [columns, setColumns] = useState(WORDLIST_COLUMNS);
  const [fillTile, setFillTile] = useState<number | null>(null);
  // Phones: the list's size, to know which rows have room for their ×N
  const [phoneSize, setPhoneSize] = useState<{ width: number; height: number } | null>(null);
  const showNames = names && players === "multi" && !isMobile;
  useLayoutEffect(() => {
    const el = listRef.current;
    if (fill && !isMobile && el) {
      const pick = () => {
        const { width, height } = el.getBoundingClientRect();
        if (!width || !height) return;
        const best = fillLayout(words, width, height, showNames);
        setColumns(best.columns);
        setFillTile(best.tile);
      };
      pick();
      const ro = new ResizeObserver(pick);
      ro.observe(el);
      return () => ro.disconnect();
    }
    setFillTile(null);
    if (!isMobile || !el) {
      setColumns(WORDLIST_COLUMNS);
      return;
    }
    const pick = () => {
      if (!document.body.classList.contains("kb-reserve")) {
        setColumns(WORDLIST_COLUMNS);
        return;
      }
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) return;
      setColumns(phoneColumns(words, width, height));
      setPhoneSize((s) => (s && s.width === width && s.height === height ? s : { width, height }));
    };
    pick();
    const ro = new ResizeObserver(pick);
    ro.observe(el);
    return () => ro.disconnect();
    // (the words' text is all that matters, not what is found)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMobile, wordsKey, fill, showNames]);

  // MODO LEXIO's ×N on a found word
  const lexioTagOf = (w: (typeof words)[number]) =>
    w.guessed && lexioWords?.[w.word]
      ? `×${fmtMultiplier(lexioWords[w.word], i18n.language)}`
      : null;

  const lengths = columnLengths(words, columns);
  const tagFits = (w: (typeof words)[number], index: number) => {
    const tag = phoneSize && lexioTagOf(w);
    if (!tag) return false;
    const { width, height } = phoneSize;
    const column = lengths[Math.floor(index / Math.ceil(words.length / columns))];
    const lane = ((width - (columns - 1) * 8) * column) / columnLetters(words, columns);
    return lane - w.word.length * phoneTile(words, columns, width, height) >= 9 + tag.length * 5;
  };
  const lanes = (fogColumns ? lengths.map(() => Math.max(...lengths)) : lengths).map(
    (n) => n + (showNames ? LANE_NAME : LANE_POINTS),
  );

  return (
    <ul
      ref={listRef}
      className={`wordlist ${showNames ? "wordlist--names" : ""} ${fillTile ? "wordlist--fill" : ""}`}
      style={
        {
          "--wordlist-rows": Math.ceil(words.length / columns),
          "--wordlist-columns": columns,
          // Same tile size for every word: based on the longest one
          "--letters": Math.max(1, ...words.map((w) => w.word.length)),
          // Phones: each column as wide as its longest word asks for, the
          // tiles sized so the columns' longest words fit side by side
          "--sum-letters": columnLetters(words, columns),
          "--wordlist-template": columnLengths(words, columns)
            .map((n) => `minmax(0, ${n}fr)`)
            .join(" "),
          // Desktop: the same, plus each row's room for its points or its
          // finder's name (in the fog, equal: a width would tell lengths)
          ...(isMobile
            ? {}
            : {
                "--wordlist-lanes": lanes.map((n) => `minmax(0, ${n}fr)`).join(" "),
                "--lane-letters": lanes.reduce((a, b) => a + b, 0),
              }),
          ...(fillTile ? { "--fill-tile": `${fillTile}px` } : {}),
        } as React.CSSProperties
      }
    >
      {words.map((wordObj, index) => (
        <li
          key={`${index}-${wordObj.word}`}
          className={`word ${wordObj.guessed ? "active" : ""} ${
            // Rooms, for those who play: words someone else found look
            // different from yours (the host's main screen shows them all
            // the same)
            players === "multi" &&
            (role === "player" || hostPlays) &&
            wordObj.guessed &&
            wordObj.guessedByName &&
            wordObj.guessedByName !== playerName
              ? "word--other"
              : ""
          } ${wordObj.word.length < minScoringLength ? "word--noscore" : ""} ${
            (bonusShort && wordObj.word.length === 4) || (bonusLong && wordObj.word.length >= 7)
              ? "word--bonus"
              : ""
          } ${wordObj.stolen ? "word--stolen" : ""} ${wordObj.golden ? "word--golden" : ""} ${wordObj.bonus ? "word--factor" : ""} ${wordObj.goldHintAt?.length ? "word--gold-hinted" : ""} ${
            wordObj.warned ? "word--warn" : ""
          } ${wordObj.cold ? "word--cold" : ""} ${upsideWords?.includes(wordObj.word) ? "word--upside" : ""} ${
            !wordObj.guessed && offLengths?.includes(wordObj.word.length) && !inFog(index) ? "word--off" : ""
          } ${
            wordObj.cue && !wordObj.guessed && !inFog(index) ? "word--cue" : ""
          } ${
            // Lupa / Pista: shown even in the fog (it hides the lengths)
            !wordObj.guessed &&
            (revealedWords?.includes(wordObj.word) || peekCount(wordObj.word) > 0)
              ? "word--peek"
              : ""
          } ${
            back.includes(wordObj.word) ? "word--back" : ""
          } ${wordObj.guessed && lexioWords?.[wordObj.word] ? "word--lexio" : ""} ${
            // (found in MODO LEXIO, or in SÚPER LEXIO: its stripes)
            !wordObj.guessed || wordObj.cold || !lexioTiers?.[wordObj.word]
              ? ""
              : lexioTiers[wordObj.word] >= 2
                ? "word--super"
                : "word--modo"
          } ${
            inFog(index) ? "word--fog"
              : ""
          }`}
          data-word={wordObj.word}
          ref={(el) => (wordRefs.current[index] = el)}
        >
          {/* Who guessed it: rooms on desktop (the host's screen). The slot
              is there on every row, so rows don't grow when a name appears */}
          {showNames && (
            <span className="playerName">
              {!wordObj.guessed ? "" : finder ? finder(wordObj.word) : wordObj.guessedByName || playerName}
            </span>
          )}
          {wordPoints && !showNames && !isMobile && (players === "single" || !names) && wordObj.guessed && (
            <span className="wordPoints">
              +{wordPoints(wordObj.word)} <small>PTS</small>
            </span>
          )}
          {/* MODO LEXIO's ×N: on the row's corner where the row is a box
              (desktop); on phones the row is the column, so on the tiles' */}
          {!isMobile && lexioTagOf(wordObj) && <span className="word__lexio-tag">{lexioTagOf(wordObj)}</span>}
          <span
            className={`wordLetters${isMobile && lexioTagOf(wordObj) ? " wordLetters--tagged" : ""}${
              // (the ×N in the room left of its tiles, if it fits there)
              tagFits(wordObj, index) ? " has-room" : ""
            }`}
          >
            {isMobile && lexioTagOf(wordObj) && <b className="word__lexio-tag">{lexioTagOf(wordObj)}</b>}
            {/* (golden words: the tag and the sparkles hug the tiles; not
                spans, so the tiles' :first-of-type still finds the first) */}
            {/* A golden word found: sparkles around it until the level ends */}
            {wordObj.golden && wordObj.guessed && !wordObj.stolen && (
              <i className="word__sparkles" aria-hidden="true">
                {SPARKLES.map((_, i) => (
                  <i key={i} style={{ "--s": i } as React.CSSProperties}>
                    ✦
                  </i>
                ))}
              </i>
            )}
            {/* Golden words and golden hints' words: their prize, on the
                tiles' top right corner (MODO LEXIO's ×N keeps the left) */}
            {!!wordObj.bonus && (
              <b className="word__lexio-tag word__golden-tag">{wordObj.bonusTag ?? `+${wordObj.bonus}`}</b>
            )}
            {/* Rima / Anagramista: it would pay now (just left of its tiles) */}
            {wordObj.cue && !wordObj.guessed && !inFog(index) && <span className="word__cue" />}
            {wordObj.word.split("").map((letter, letterIndex) => {
              const wrap = wrapAt(wordObj, index, letterIndex);
              return (
                <span
                  key={`${index}-${wordObj.word}-${letter}-${letterIndex}`}
                  // (found: the letters turn one after another)
                  style={{ "--li": letterIndex } as React.CSSProperties}
                  className={`letter ${
                    !wordObj.guessed &&
                    (revealedWords?.includes(wordObj.word) || letterIndex < peekCount(wordObj.word))
                      ? "letter--peek"
                      : ""
                  } ${
                    // (only on words already found: on a hidden one it would
                    // tell where that letter goes)
                    struckLetter === letter && wordObj.guessed ? "letter--struck" : ""
                  } ${
                    !wordObj.guessed &&
                    !rowFogged(index, wordObj.word) &&
                    hints?.some((h) => h.word === wordObj.word && h.index === letterIndex)
                      ? `letter--hint${wordObj.goldHintAt?.includes(letterIndex) ? " letter--gold-hint" : ""}`
                      : ""
                  } ${wrap ? "letter--wrapped" : ""} ${wrap && (wrap.left ?? 1) === 2 ? "letter--wrapped2" : ""} ${
                    wrap && (wrap.left ?? 1) > 2 ? "letter--wrapped3" : ""
                  } ${wrap?.taps ? `letter--tapped${wrap.taps % 2}` : ""}`}
                  {...(wrap
                    ? {
                        role: "button",
                        onPointerDown: (ev: React.PointerEvent) => {
                          // (the keyboard stays where it is)
                          ev.preventDefault();
                          onUnwrap?.(wordObj.word, letterIndex);
                        },
                      }
                    : {})}
                >
                  <span>
                    {covered &&
                    letterIndex >= 1 &&
                    !hints?.some((h) => h.word === wordObj.word && h.index === letterIndex)
                      ? "?"
                      : letter}
                  </span>
                </span>
              );
            })}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** (memo: the game screens render on every key and every second; the board,
 *  some 150 tiles, only when something of its own changes. Keep what they
 *  pass steady: no arrays or functions made on the spot) */
const WordListMemo = memo(WordListView);

export default function WordList({
  percentage,
  gameMechanics,
  SHOW_LETTERS_PERCENTAGE,
  ...view
}: WordListProps) {
  return (
    <WordListMemo {...view} covered={gameMechanics.first && percentage > SHOW_LETTERS_PERCENTAGE} />
  );
}

/** A golden word's sparkles (where each one goes: CSS, by --s) */
const SPARKLES = [0, 1, 2, 3, 4];

/** Sum, over the columns, of each column's longest word (column-major). */
/** The phone board's tile (px) with this many columns, as its CSS works
 *  it out (index.scss, `.mobile body.kb-reserve .letter`: --tile) */
const phoneTile = (words: Word[], columns: number, width: number, height: number) => {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const rows = Math.max(1, Math.ceil(words.length / columns));
  return Math.min(
    1.875 * rem,
    (width - (columns - 1) * 0.5 * rem) / columnLetters(words, columns) - ROW_EDGE_PX,
    (height - (rows - 1)) / rows,
  );
};

/** Each row keeps 2 px on its left; shared by a column's tiles (4 or more:
 *  the shortest word), at most this much per tile */
const ROW_EDGE_PX = 0.5;

/** Phones: 2 columns when the words fit with bigger tiles, else 3 */
const phoneColumns = (words: Word[], width: number, height: number) =>
  words.length > 1 && phoneTile(words, 2, width, height) > phoneTile(words, 3, width, height) + 1
    ? 2
    : WORDLIST_COLUMNS;

/** Desktop: the room left of a row's tiles (its points, or its finder's
 *  name), in tiles */
const LANE_POINTS = 1.8;
const LANE_NAME = 2.2;

/** The main screen's board: rem of each row besides its tiles (the finder's
 *  tile and the row's padding), between columns, and the biggest tile */
const FILL_NAME_REM = 2.75;
const FILL_PAD_REM = 0.75;
const FILL_GAP_REM = 1.5;
const FILL_MAX_REM = 4;
/** …and px of each row besides its tile (padding, outline and gap) */
const FILL_ROW_PX = 12;

/** The columns (1 to 3) with the biggest tiles, and that tile (px) */
function fillLayout(words: Word[], width: number, height: number, withNames: boolean) {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  let best = { columns: WORDLIST_COLUMNS, tile: 0 };
  for (let columns = WORDLIST_COLUMNS; columns >= 1; columns--) {
    const rows = Math.max(1, Math.ceil(words.length / columns));
    const letters = columnLetters(words, columns);
    const side = columns * (FILL_PAD_REM + (withNames ? FILL_NAME_REM : 0)) + (columns - 1) * FILL_GAP_REM;
    const tile = Math.floor(Math.min(FILL_MAX_REM * rem, (width - side * rem) / letters - 1, height / rows - FILL_ROW_PX));
    if (tile > best.tile) best = { columns, tile };
  }
  return { ...best, tile: Math.max(16, best.tile) };
}

/** Letters of each column's longest word (column-major; an empty column
 *  counts as the one before it) */
function columnLengths(words: Word[], columns: number): number[] {
  const rows = Math.max(1, Math.ceil(words.length / columns));
  const out: number[] = [];
  for (let c = 0; c < columns; c++) {
    const col = words.slice(c * rows, (c + 1) * rows);
    out.push(col.length ? Math.max(...col.map((w) => w.word.length)) : (out[c - 1] ?? 1));
  }
  return out;
}

function columnLetters(words: Word[], columns: number): number {
  return Math.max(1, columnLengths(words, columns).reduce((a, b) => a + b, 0));
}
