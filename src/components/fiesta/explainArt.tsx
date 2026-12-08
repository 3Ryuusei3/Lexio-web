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
    w1: "CAMA",
    w2: "MINA",
    w3: "COSA",
    intruder: "CERO",
    scrambled: "RSCOA",
    solved: "ROSCA",
    pattern: "CA_A",
    noE: "PINTA",
    withE: "PINTE",
    eLetters: "PIENTA",
    board1: "SOL",
    board2: "LOSA",
    board3: "SALON",
    big: "GUIRNALDA",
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
  },
  en: {
    real: "CASTLE",
    fake: "CASPLE",
    letters: "TRAINS",
    w1: "RAIN",
    w2: "STAR",
    w3: "SNIT",
    intruder: "TRAP",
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
  },
};

const lang = (): Lang => (getPlayLanguage() === "en" ? "en" : "es");

function Tiles({ v, hidden = [], marked = [], mark = "" }: { v: string; hidden?: number[]; marked?: number[]; mark?: string }) {
  return (
    <div className="selectedWord fiesta-tiles fiesta-art__tiles">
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
const Crossed = ({ children }: { children: React.ReactNode }) => <span className="fiesta-art__crossed">{children}</span>;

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
        <Words key={2} list={[[x.w1, true], [x.w2, true], [x.intruder, false], [x.w3, true]]} />,
        <Row key={3}>
          <Player c="A" color={YELLOW} />
          <Big>{i18n.t("fiesta.art.caught", { word: x.intruder })}</Big>
        </Row>,
      ];
    case "desorden":
      return [
        <Tiles key={1} v={x.scrambled} />,
        <Row key={2}>
          <Arrow />
          <BoardWord word={x.solved} shown />
        </Row>,
        <Col key={3}>
          <Big>1.º</Big>
          <Pips n={5} on={1} />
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
        <Tiles key={1} v={x.letters} hidden={[2]} />,
        <Words key={2} list={[[x.w1, true], [x.w2, true], [x.w3, false]]} />,
        <Row key={3}>
          <Chip>A · {x.w3}</Chip>
          <Chip tone="btn--lose">B · {x.intruder}</Chip>
        </Row>,
      ];
    case "memoriza":
      return [
        <Col key={1}>
          <Tiles v={x.letters} />
          <Chip>1 S</Chip>
        </Col>,
        <Tiles key={2} v={x.letters} hidden={x.letters.split("").map((_, i) => i)} />,
        <Words key={3} list={[[x.w1, true], [x.w2, false], [x.w3, true]]} />,
      ];
    case "enOrden":
      return [
        <Col key={1}>
          <Row>
            <Player c="A" color={YELLOW} />
            <Tiles v={x.solved.slice(0, 2)} />
          </Row>
          <Row>
            <Player c="M" color={GREEN} />
            <Tiles v={x.solved.slice(2)} />
          </Row>
        </Col>,
        <div key={2} className="selectedWord fiesta-tiles fiesta-art__tiles fiesta-building">
          {x.solved.split("").map((c, i) => (
            <span key={i} className="selectedLetter" style={{ "--owner": i < 2 ? YELLOW : GREEN } as React.CSSProperties}>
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
          <Chip>120 S</Chip>
          <Big>{i18n.t("fiesta.art.boom")}</Big>
        </Col>,
      ];
    case "masLarga":
      return [
        <Tiles key={1} v={x.big} />,
        <Tiles key={2} v={x.big.slice(0, 6)} hidden={[0, 1, 2, 3, 4, 5]} />,
        <Big key={3}>{tf("fiesta.games.masLarga.done")}</Big>,
      ];
    case "tictac":
      return [
        <Words key={1} list={[[x.board1, true], [x.board2, false], [x.board3, true]]} />,
        <Row key={2}>
          <Player c="A" color={YELLOW} />
          <Chip>6 S</Chip>
        </Row>,
        <Row key={3}>
          <Player c="A" color={YELLOW} />
          <Player c="L" color={ORANGE} />
          <Player c="M" color={GREEN} />
        </Row>,
      ];
    case "mentira":
      return [
        <Tiles key={1} v={x.fakes} />,
        <Tiles key={2} v={x.fakes} marked={[1, 5]} mark="fake" />,
        <Row key={3}>
          <Chip>30 S</Chip>
          <Chip>20 S</Chip>
          <Chip>10 S</Chip>
        </Row>,
      ];
    case "compartir":
      return [
        <Row key={1}>
          <span className="fiesta-art__phone">
            <Words list={[[x.board2, false]]} />
          </span>
          <span className="fiesta-art__phone">
            <Tiles v={x.board2.slice(0, 2)} />
          </span>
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
          <Big>2 S</Big>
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
          <Tiles v={x.lad1} />
          <Tiles v={x.lad2} marked={[1]} mark="is-changed" />
        </Col>,
        <Row key={2}>
          <Player c="A" color={YELLOW} />
          <Arrow />
          <Player c="B" color={ORANGE} />
        </Row>,
        <Col key={3}>
          <Tiles v={x.lad3} />
          <Chip>{tf("fiesta.games.escalera.leftOne")}</Chip>
        </Col>,
      ];
    case "lexidle":
      return [
        <Col key={1}>
          <Tiles v={x.lexTry} marked={[0]} mark="is-g" />
          <Tiles v={x.lex} hidden={[0, 1, 2, 3, 4]} />
        </Col>,
        <Row key={2}>
          <Player c="A" color={YELLOW} />
          <Player c="B" color={ORANGE} />
          <Player c="C" color={GREEN} />
        </Row>,
        <Col key={3}>
          <Tiles v={x.lex} marked={[0, 1, 2, 3, 4]} mark="is-g" />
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
  }
}
