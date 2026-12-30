/**
 * Little pictures for each game's rules (one per step), made of the app's
 * own pieces: tiles, board words, player tiles, buttons. The example words
 * follow the language.
 */
import i18n from "../../i18n/config";
import type { FiestaGameId } from "../../modes/fiesta/types";
import { BoardWord } from "./parts";
import { Gallows } from "./games4";
import { getPlayLanguage } from "../../i18n/playLanguage";

type Lang = "es" | "en";

/** Example words for the pictures */
const EX: Record<Lang, Record<string, string>> = {
  es: {
    real: "CASTOR",
    fake: "CASPOR",
    letters: "CAMINOS",
    w1: "MANOS",
    w2: "MINA",
    w3: "COSA",
    intruder: "PISO",
    fit: "MANOS",
    noFit1: "MANTO",
    noFit2: "MARCO",
    scrambled: "RSCOA",
    solved: "ROSCA",
    pattern: "CA_A",
    noE: "PINTA",
    withE: "PINTE",
    eLetters: "PIENTA",
    board1: "SOL",
    board2: "LOSA",
    board3: "SALON",
    big: "CAMIONES",
    fakes: "LXOSAW",
    good: "LOSA",
    bad: "LOSO",
    lad1: "CASA",
    lad2: "COSA",
    lad3: "COPA",
    lex: "PERRO",
    lexTry: "PARED",
    pairA: "AMOR",
    pairB: "ROMA",
    pairC: "SACO",
    pairD: "COSA",
    uniq: "MANSO",
    start: "PAN",
    tele: "PANDA",
    teleNo: "PANAL",
    farolStart: "CU",
    farolReal: "CUBIL",
    farolFake: "CUMBRO",
    farolFake2: "CUSTEL",
    lie: "NASMO",
    secs: "3 SEG",
    ordered: "MANOS",
    notOrdered: "MINA",
    wall: "SOT/RLA",
    wallWord: "xx_/_xx",
    wallAfter: "MEI/RNT",
    wallFresh: "xxx/_x_",
    soup: "TCASA/OLNRE/SOPAM",
    soupWord: "SOPA",
    abc1: "CAMA",
    abc2: "CASA",
    abc3: "ZAPATO",
    shout: "CAMINO",
    shoutMix: "NOCIMA",
    ten: "TPAMSLORIA",
    tenLong: "MARIPOSA",
    tenShort: "PALOS",
  },
  en: {
    real: "CASTLE",
    fake: "CASPLE",
    letters: "TRAINS",
    w1: "RAIN",
    w2: "STAR",
    w3: "SNIT",
    intruder: "TRAP",
    fit: "RAIN",
    noFit1: "RAID",
    noFit2: "TRAP",
    scrambled: "OHSUE",
    solved: "HOUSE",
    pattern: "CA_E",
    noE: "PAINT",
    withE: "PAINTE",
    eLetters: "PAINTE",
    board1: "SUN",
    board2: "NOTE",
    board3: "STONE",
    big: "GARLANDS",
    fakes: "STXONW",
    good: "NOTE",
    bad: "NOTS",
    lad1: "COLD",
    lad2: "CORD",
    lad3: "CARD",
    lex: "HOUSE",
    lexTry: "HORSE",
    pairA: "STOP",
    pairB: "POTS",
    pairC: "LIST",
    pairD: "SILT",
    uniq: "SATIN",
    start: "PAN",
    tele: "PANDA",
    teleNo: "PANIC",
    farolStart: "GR",
    farolReal: "GRIST",
    farolFake: "GROFFLE",
    farolFake2: "GRUNDO",
    lie: "TRISA",
    secs: "3 SEC",
    ordered: "TRAIN",
    notOrdered: "STAR",
    wall: "NOS/RTE",
    wallWord: "xx_/_xx",
    wallAfter: "MAI/RLS",
    wallFresh: "xxx/_x_",
    soup: "TSTAR/OLNME/SOUPA",
    soupWord: "SOUP",
    abc1: "CAKE",
    abc2: "CANDLE",
    abc3: "ZEBRA",
    shout: "YELLOW",
    shoutMix: "LOWLEY",
    ten: "NSAEHTLIPO",
    tenLong: "HOSPITAL",
    tenShort: "PLANE",
  },
};

const lang = (): Lang => (getPlayLanguage() === "en" ? "en" : "es");

function Tiles({
  v,
  hidden = [],
  marked = [],
  mark = "",
  small = false,
}: {
  v: string;
  hidden?: number[];
  marked?: number[];
  mark?: string;
  /** Smaller tiles (long words, or several rows) */
  small?: boolean;
}) {
  return (
    <div className={`selectedWord fiesta-tiles fiesta-art__tiles ${small ? "fiesta-art__tiles--sm" : ""}`}>
      {v.split("").map((c, i) => (
        <span
          key={i}
          className={`selectedLetter ${hidden.includes(i) || c === "_" ? "hidden" : ""} ${marked.includes(i) ? mark : ""}`}
        >
          {hidden.includes(i) || c === "_" ? "?" : c}
        </span>
      ))}
    </div>
  );
}

function Player({ c, color }: { c: string; color: string }) {
  return (
    <span className="player-tile fiesta-art__player" style={{ background: color }}>
      {c}
    </span>
  );
}

const Arrow = () => (
  <svg viewBox="0 0 60 24" width="56" height="24" aria-hidden="true" className="fiesta-art__arrow">
    <path d="M4 12h44M40 4l10 8-10 8" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const Big = ({ children }: { children: React.ReactNode }) => <span className="fiesta-art__big">{children}</span>;
const Chip = ({ children, tone = "" }: { children: React.ReactNode; tone?: string }) => (
  <span className={`btn btn--deco btn--xs ${tone}`}>{children}</span>
);
const Words = ({ list }: { list: [string, boolean][] }) => (
  <div className="fiesta-art__words">
    {list.map(([w, found]) => (
      <BoardWord key={w} word={w} shown={found} />
    ))}
  </div>
);
const Pips = ({ n, on }: { n: number; on: number }) => (
  <div className="fiesta-art__pips">
    {Array.from({ length: n }, (_, i) => (
      <span key={i} className={i < on ? "is-on" : ""} />
    ))}
  </div>
);
const Row = ({ children }: { children: React.ReactNode }) => <div className="fiesta-art__row">{children}</div>;
const Col = ({ children }: { children: React.ReactNode }) => <div className="fiesta-art__col">{children}</div>;
/** A wrong word: a cross before it (not struck through: easier to read) */
const Crossed = ({ children }: { children: React.ReactNode }) => <span className="fiesta-art__crossed">✗ {children}</span>;
/** A word to pick (INTRUSA, CORRECTA): good, bad or being tapped */
const Opt = ({ children, tone = "" }: { children: React.ReactNode; tone?: "" | "bad" | "good" | "press" }) => (
  <span className={`fiesta-art__opt ${tone ? `is-${tone}` : ""}`}>
    {tone === "bad" ? "✗ " : tone === "good" ? "✓ " : ""}
    {children}
  </span>
);
/** A phone with what you see on it */
const Phone = ({ children, who, color }: { children: React.ReactNode; who?: string; color?: string }) => (
  <span className="fiesta-art__phone">
    {who && color && <Player c={who} color={color} />}
    {children}
  </span>
);
/** Its children come in one after the other, in a loop */
const Seq = ({ children, col = false }: { children: React.ReactNode; col?: boolean }) => (
  <div className={`fiesta-art__${col ? "col" : "row"} fiesta-art__seq`}>
    {(Array.isArray(children) ? children : [children]).map((c, i) => (
      <span key={i} style={{ "--i": i } as React.CSSProperties}>
        {c}
      </span>
    ))}
  </div>
);

/** DERRUMBE's wall, a few blocks of it (rows with "/"): the ones of a word
 *  marked, or the new ones on top */
const Bricks = ({ rows, marked = "", fresh = "" }: { rows: string; marked?: string; fresh?: string }) => (
  <div className="fiesta-art__col fiesta-art__bricks">
    {rows.split("/").map((row, r) => (
      <Tiles
        key={r}
        v={row}
        small
        marked={[...row].flatMap((_, c) => ((marked || fresh).split("/")[r]?.[c] === "x" ? [c] : []))}
        mark={marked ? "is-taken" : "is-fresh"}
      />
    ))}
  </div>
);

const YELLOW = "var(--clr-accent-primary)";
const ORANGE = "var(--clr-babel)";
const GREEN = "var(--clr-still)";

/** The three pictures of a game's rules */
export function explainArt(game: FiestaGameId): React.ReactNode[] {
  const x = EX[lang()];
  const tf = i18n.t.bind(i18n);
  switch (game) {
    case "existe":
      return [
        <Col key={1}>
          <Tiles v={x.real} />
          <Tiles v={x.fake} />
        </Col>,
        <Row key={2}>
          <span className="fiesta-art__btn fiesta-art__btn--yes">{tf("fiesta.games.existe.yes")}</span>
          <span className="fiesta-art__btn fiesta-art__btn--no">{tf("fiesta.games.existe.no")}</span>
        </Row>,
        <Col key={3}>
          <Big>+150</Big>
          <Row>
            <Chip>{tf("fiesta.score.speed", { n: 50 })}</Chip>
            <Chip>{tf("fiesta.score.streakX", { n: "1.2" })}</Chip>
          </Row>
        </Col>,
      ];
    case "intrusa":
      return [
        <Tiles key={1} v={x.letters} />,
        <Col key={2}>
          <Opt>{x.w1}</Opt>
          <Opt>{x.w2}</Opt>
          <Opt tone="bad">{x.intruder}</Opt>
          <Opt>{x.w3}</Opt>
        </Col>,
        <Phone key={3} who="A" color={YELLOW}>
          <Opt>{x.w1}</Opt>
          <Opt tone="press">{x.intruder}</Opt>
          <Opt>{x.w3}</Opt>
        </Phone>,
      ];
    case "desorden":
      return [
        <Tiles key={1} v={x.scrambled} />,
        <Seq key={2} col>
          <Tiles v={x.scrambled} small />
          <span className="fiesta-art__down">
            <Arrow />
          </span>
          <BoardWord word={x.solved} shown />
        </Seq>,
        <Col key={3}>
          <Row>
            <Player c="A" color={YELLOW} />
            <Big>1.º</Big>
            <Chip>+150</Chip>
          </Row>
          <Row>
            <Player c="M" color={GREEN} />
            <Big>2.º</Big>
            <Chip>+110</Chip>
          </Row>
        </Col>,
      ];
    case "rellena":
      return [
        <Tiles key={1} v={x.pattern} />,
        <Row key={2}>
          <span className="fiesta-art__key is-taken">
            S <Player c="A" color={YELLOW} />
          </span>
          <span className="fiesta-art__key">M</span>
          <span className="fiesta-art__key">P</span>
        </Row>,
        <Big key={3}>{tf("fiesta.result.outOfLetters")}</Big>,
      ];
    case "sinLaE":
      return [
        <Tiles key={1} v={x.eLetters} marked={[x.eLetters.indexOf("E")]} mark="fiesta-banned" />,
        <Col key={2}>
          <BoardWord word={x.noE} shown />
          <Crossed>{x.withE}</Crossed>
        </Col>,
        <Pips key={3} n={5} on={2} />,
      ];
    case "correcta":
      return [
        <Col key={1}>
          <Tiles v={x.letters} />
          <div className="fiesta-art__words">
            <BoardWord word={x.w2} shown />
            <BoardWord word={x.fit} shown={false} className="fiesta-target" />
          </div>
        </Col>,
        <Col key={2}>
          <Opt tone="bad">{x.noFit1}</Opt>
          <Opt tone="good">{x.fit}</Opt>
          <Opt tone="bad">{x.noFit2}</Opt>
        </Col>,
        <Phone key={3} who="A" color={YELLOW}>
          <Opt>{x.noFit1}</Opt>
          <Opt tone="press">{x.fit}</Opt>
          <Opt>{x.noFit2}</Opt>
        </Phone>,
      ];
    case "memoriza":
      return [
        <Col key={1}>
          <Tiles v={x.letters} />
          <Chip>1 s</Chip>
        </Col>,
        <Tiles key={2} v={x.letters} hidden={x.letters.split("").map((_, i) => i)} />,
        <Words key={3} list={[[x.w1, true], [x.w2, false], [x.w3, true]]} />,
      ];
    case "enOrden":
      return [
        <Row key={1}>
          <Phone who="A" color={YELLOW}>
            <Tiles v={x.solved.slice(0, 2)} />
          </Phone>
          <Phone who="M" color={GREEN}>
            <Tiles v={x.solved.slice(2)} />
          </Phone>
        </Row>,
        <div key={2} className="selectedWord fiesta-tiles fiesta-art__tiles fiesta-building fiesta-art__seq">
          {x.solved.split("").map((c, i) => (
            <span
              key={i}
              className="selectedLetter"
              style={{ "--i": i } as React.CSSProperties}
            >
              {c}
            </span>
          ))}
        </div>,
        <Col key={3}>
          <Words list={[[x.board1, true], [x.board2, true], [x.board3, false]]} />
          <Chip>50 %</Chip>
        </Col>,
      ];
    case "bailan":
      return [
        <Tiles key={1} v={x.letters.split("").reverse().join("")} />,
        <Words key={2} list={[[x.w1, true], [x.w2, true]]} />,
        <Big key={3}>+80</Big>,
      ];
    case "patata":
      return [
        <Row key={1}>
          <Player c="A" color={YELLOW} />
          <Arrow />
          <Player c="M" color={GREEN} />
          <span className="fiesta-art__potato" aria-hidden="true" />
        </Row>,
        <Words key={2} list={[[x.board1, true], [x.board2, true], [x.board3, false]]} />,
        <Col key={3}>
          <Chip>120 s</Chip>
          <Big>{i18n.t("fiesta.art.boom")}</Big>
        </Col>,
      ];
    case "masLarga":
      return [
        <Tiles key={1} v={x.big} small />,
        <Tiles key={2} v={x.big.slice(0, 6)} hidden={[0, 1, 2, 3, 4, 5]} small />,
        <Big key={3}>{tf("fiesta.games.masLarga.done")}</Big>,
      ];
    case "tictac":
      return [
        <Col key={1}>
          <Tiles v={x.letters} small />
          <Chip>{tf("fiesta.games.tictac.order.len", { v: 5 })}</Chip>
        </Col>,
        <Col key={2}>
          <Opt tone="bad">{x.notOrdered}</Opt>
          <Opt tone="good">{x.ordered}</Opt>
        </Col>,
        <Seq key={3}>
          <Big>×1</Big>
          <Big>×2</Big>
          <Big>×3</Big>
          <Big>×4</Big>
        </Seq>,
      ];
    case "falso":
      return [
        <Words key={1} list={[[x.w1, true], [x.lie, true], [x.w2, true]]} />,
        <Phone key={2} who="A" color={YELLOW}>
          <Opt>{x.w1}</Opt>
          <Opt tone="press">{x.lie}</Opt>
          <Opt>{x.w2}</Opt>
        </Phone>,
        <Col key={3}>
          <Row>
            <Opt tone="good">{x.lie}</Opt>
            <Chip>+60</Chip>
          </Row>
          <Row>
            <Opt tone="bad">{x.w1}</Opt>
            <Chip>{x.secs}</Chip>
          </Row>
        </Col>,
      ];
    case "diez":
      return [
        <Phone key={1} who="A" color={YELLOW}>
          <Opt>3</Opt>
          <Opt tone="press">4</Opt>
          <Opt>5</Opt>
          <Opt>6</Opt>
        </Phone>,
        <Tiles key={2} v={x.ten} small />,
        <Col key={3}>
          <Row>
            <BoardWord word={x.tenLong} shown />
            <Chip>+130</Chip>
          </Row>
          <Row>
            <BoardWord word={x.tenShort} shown />
            <Chip>+50</Chip>
          </Row>
        </Col>,
      ];
    case "derrumbe":
      return [
        <Bricks key={1} rows={x.wall} marked={x.wallWord} />,
        <Bricks key={2} rows={x.wallAfter} fresh={x.wallFresh} />,
        <Col key={3}>
          <Row>
            <Words list={[[x.board2, true]]} />
            <Chip>+40</Chip>
          </Row>
          <Row>
            <Words list={[[x.board3, true]]} />
            <Chip>+60</Chip>
          </Row>
        </Col>,
      ];
    case "sopa":
      return [
        <Bricks key={1} rows={x.soup} />,
        <Row key={2}>
          <Bricks rows={x.soup} marked="_____/_____/xxxx_" />
          <Phone who="A" color={YELLOW}>
            <Opt tone="press">{x.soupWord}</Opt>
          </Phone>
        </Row>,
        <Col key={3}>
          <Row>
            <Player c="A" color={YELLOW} />
            <BoardWord word={x.soupWord} shown />
          </Row>
          <Row>
            <Player c="M" color={GREEN} />
            <Crossed>{x.soupWord}</Crossed>
          </Row>
        </Col>,
      ];
    case "mentira":
      return [
        <Tiles key={1} v={x.fakes} />,
        <Tiles key={2} v={x.fakes} marked={[1, 5]} mark="fake" />,
        <Row key={3}>
          <Chip>30 s</Chip>
          <Chip>20 s</Chip>
          <Chip>10 s</Chip>
        </Row>,
      ];
    case "compartir":
      return [
        <Row key={1}>
          <Phone>
            <Words list={[[x.board2, false]]} />
          </Phone>
          <Phone>
            <Tiles v={x.board2.slice(0, 2)} />
          </Phone>
          <span className="fiesta-art__phone fiesta-art__phone--type">ABC</span>
        </Row>,
        <Big key={2}>{tf("fiesta.games.compartir.talk")}</Big>,
        <Col key={3}>
          <Words list={[[x.board1, true], [x.board2, true], [x.board3, false]]} />
          <Chip>50 %</Chip>
        </Col>,
      ];
    case "ahorcado":
      return [
        <Row key={1}>
          <Gallows misses={3} className="fiesta-art__gallows" />
          <Tiles v={x.solved} hidden={[0, 2, 4]} />
        </Row>,
        <Row key={2}>
          <Player c="A" color={YELLOW} />
          <Tiles v={x.solved[1]} />
          <Big>+30</Big>
        </Row>,
        <Col key={3}>
          <Big>{x.solved}</Big>
          <Chip>+150</Chip>
        </Col>,
      ];
    case "pesca":
      return [
        <Row key={1}>
          <span className="fiesta-fish is-good fiesta-art__fish">{x.good}</span>
          <span className="fiesta-fish fiesta-art__fish">{x.bad}</span>
        </Row>,
        <Col key={2}>
          <Tiles v={x.board3} />
          <span className="fiesta-fish is-good fiesta-art__fish">{x.good}</span>
        </Col>,
        <Row key={3}>
          <Crossed>{x.bad}</Crossed>
          <Big>2 s</Big>
        </Row>,
      ];
    case "destapa":
      return [
        <Col key={1}>
          <Tiles v={x.solved} hidden={[0, 2, 3, 4]} />
          <Tiles v={x.solved} hidden={[0, 3]} />
        </Col>,
        <Row key={2}>
          <Player c="A" color={YELLOW} />
          <Tiles v={x.solved} />
        </Row>,
        <Col key={3}>
          <Big>+150</Big>
          <Chip>{tf("fiesta.games.destapa.hidden", { n: 2, points: 25 })}</Chip>
        </Col>,
      ];
    case "escalera":
      return [
        <Col key={1}>
          <Tiles v={x.lad1} small />
          <span className="fiesta-art__dots" aria-hidden="true">⋮</span>
          <Tiles v={x.lad3} small />
        </Col>,
        <Seq key={2} col>
          <Tiles v={x.lad1} small />
          <Tiles v={x.lad2} marked={[1]} mark="is-changed" small />
        </Seq>,
        <Col key={3}>
          <Tiles v={x.lad2} small />
          <Chip>{tf("fiesta.games.escalera.leftOne")}</Chip>
        </Col>,
      ];
    case "lexidle":
      return [
        <Col key={1}>
          <Tiles v={x.lexTry} marked={[0]} mark="is-g" small />
          <Tiles v={x.lex} hidden={[0, 1, 2, 3, 4]} small />
        </Col>,
        <div key={2} className="fiesta-art__legend">
          <Tiles v="P" marked={[0]} mark="is-g" small />
          <span>{tf("fiesta.games.lexidle.artGreen")}</span>
          <Tiles v="R" marked={[0]} mark="is-y" small />
          <span>{tf("fiesta.games.lexidle.artYellow")}</span>
          <Tiles v="D" marked={[0]} mark="is-x" small />
          <span>{tf("fiesta.games.lexidle.artGrey")}</span>
        </div>,
        <Col key={3}>
          <Tiles v={x.lex} marked={[0, 1, 2, 3, 4]} mark="is-g" small />
          <Big>+300</Big>
        </Col>,
      ];
    case "parejas":
      return [
        <Words key={1} list={[[x.pairA, true], [x.pairC, true], [x.pairB, true], [x.pairD, true]]} />,
        <Row key={2}>
          <span className="fiesta-card is-open fiesta-art__card">{x.pairA}</span>
          <span className="fiesta-card is-open fiesta-art__card">{x.pairB}</span>
        </Row>,
        <Col key={3}>
          <Big>1.º</Big>
          <Chip>+150</Chip>
        </Col>,
      ];
    case "unica":
      return [
        <Tiles key={1} v={x.letters} />,
        <Col key={2}>
          <Row>
            <Player c="A" color={YELLOW} />
            <Opt tone="bad">{x.w1}</Opt>
          </Row>
          <Row>
            <Player c="M" color={GREEN} />
            <Opt tone="bad">{x.w1}</Opt>
          </Row>
          <Row>
            <Player c="L" color={ORANGE} />
            <Opt tone="good">{x.uniq}</Opt>
          </Row>
        </Col>,
        <Col key={3}>
          <BoardWord word={x.uniq} shown />
          <Big>+140</Big>
        </Col>,
      ];
    case "telepatia":
      return [
        <Row key={1}>
          <Tiles v={x.start} />
          <Big>…</Big>
        </Row>,
        <Col key={2}>
          <Row>
            <Player c="A" color={YELLOW} />
            <Opt tone="good">{x.tele}</Opt>
          </Row>
          <Row>
            <Player c="M" color={GREEN} />
            <Opt tone="good">{x.tele}</Opt>
          </Row>
          <Row>
            <Player c="L" color={ORANGE} />
            <Opt tone="bad">{x.teleNo}</Opt>
          </Row>
        </Col>,
        <Col key={3}>
          <Big>{x.tele} ×3</Big>
          <Chip>+150</Chip>
        </Col>,
      ];
    case "farol":
      return [
        <Col key={1}>
          <Tiles v={x.farolStart} />
          <Row>
            <Player c="A" color={YELLOW} />
            <Opt>{x.farolFake}</Opt>
          </Row>
        </Col>,
        <Col key={2}>
          <Opt>{x.farolFake}</Opt>
          <Opt tone="press">{x.farolReal}</Opt>
          <Opt>{x.farolFake2}</Opt>
        </Col>,
        <Col key={3}>
          <Row>
            <Opt tone="good">{x.farolReal}</Opt>
            <Chip>+100</Chip>
          </Row>
          <Row>
            <Player c="M" color={GREEN} />
            <Arrow />
            <Player c="A" color={YELLOW} />
            <Chip>+50</Chip>
          </Row>
        </Col>,
      ];
    case "cuenta":
      return [
        <Col key={1}>
          <Tiles v={x.letters} small />
          <Big>{x.w1.length + x.w2.length}</Big>
        </Col>,
        <Col key={2}>
          <Row>
            <Player c="A" color={YELLOW} />
            <Opt>{x.w1}</Opt>
            <Chip>{x.w1.length}</Chip>
          </Row>
          <Row>
            <Player c="M" color={GREEN} />
            <Opt>{x.w2}</Opt>
            <Chip>{x.w2.length}</Chip>
          </Row>
        </Col>,
        <Col key={3}>
          <Big>
            {x.w1.length} + {x.w2.length} = {x.w1.length + x.w2.length}
          </Big>
          <Opt tone="good">{tf("fiesta.games.cuenta.exact")}</Opt>
        </Col>,
      ];
    case "abecedario":
      return [
        <Row key={1}>
          <Phone who="A" color={YELLOW}>
            <Opt>{x.abc2}</Opt>
          </Phone>
          <Phone who="M" color={GREEN}>
            <Opt>{x.abc1}</Opt>
          </Phone>
        </Row>,
        <Seq key={2} col>
          <Opt>1. {x.abc1}</Opt>
          <Opt>2. {x.abc2}</Opt>
          <Opt>3. {x.abc3}</Opt>
        </Seq>,
        <Col key={3}>
          <Row>
            <Opt tone="bad">{x.abc2}</Opt>
            <Chip>−3 s</Chip>
          </Row>
          <Opt tone="good">{x.abc1}</Opt>
        </Col>,
      ];
    case "gritos":
      return [
        <Phone key={1} who="A" color={YELLOW}>
          <Tiles v={x.shoutMix} small />
        </Phone>,
        <Col key={2}>
          <Big>{tf("fiesta.games.gritos.cry", { word: x.shout })}</Big>
          <Phone who="M" color={GREEN}>
            <Opt tone="press">{x.shout}</Opt>
          </Phone>
        </Col>,
        <Col key={3}>
          <Opt tone="good">{x.shout}</Opt>
          <Row>
            <Opt tone="bad">{x.w1}</Opt>
            <Chip>−2 s</Chip>
          </Row>
        </Col>,
      ];
  }
}
