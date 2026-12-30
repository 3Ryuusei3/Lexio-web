/**
 * The pictures of each mode's "cómo se juega" (the texts are in
 * onboarding.<mode>.s<n> of the i18n files: h title, p text, note).
 */
import LexioBulbs from "../../components/game/LexioBulbs";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { HowtoMode } from "../../utils/howtoSeen";
import { MODE_SYMBOL } from "../modeSymbols";
import {
  Arrow,
  Chip,
  Clock,
  Col,
  FakeButton,
  HeartIcon,
  HudCard,
  MiniWords,
  Pill,
  PlayerTile,
  Podium,
  Row,
  STROKE,
  Tiles,
  useWordPoints,
} from "./parts";

const Y = "#ffcc1f";
const O = "#ff9d3d";
const G = "#1ae940";
const C = "#1dffee";
const P = "#f85091";
const L = "#c88efe";
const CR = "#fff6dc";
const TIP = "#b3d7fb";
/** Hint letters (index.scss, --clr-hint) */
const HINT = "#c39bff";

const STAR = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d="M12 2.5l2.6 6.2 6.7.6-5.1 4.4 1.6 6.6L12 16.8l-5.8 3.5 1.6-6.6-5.1-4.4 6.7-.6z" />
  </svg>
);
const CROWN = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" />
  </svg>
);
const DIAMOND = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path {...STROKE} strokeWidth="3.2" d="M12 2.5 20.5 12 12 21.5 3.5 12z" />
  </svg>
);

const TOP_NAMES: [string, string][] = [
  ["A", Y],
  ["L", O],
  ["M", G],
];

function useRanking() {
  const { t } = useTranslation();
  const you = t("onboarding.common.you");
  return (values: string[], tabs: string[]) => (
    <Col gap={12}>
      <Row gap={6}>
        {tabs.map((x, i) => (
          <Pill key={x} color={i ? CR : Y}>
            {x}
          </Pill>
        ))}
      </Row>
      <Podium
        top={TOP_NAMES.map(([l, c], i) => [l, c, ["ANA", "LUIS", "MAR"][i], values[i]] as [string, string, string, string])}
        rest={[
          [4, "SOFÍA", values[3]],
          [5, you, values[4]],
        ]}
        you={you}
      />
    </Col>
  );
}

export function useSlides(mode: HowtoMode): ReactNode[] {
  const { t, i18n } = useTranslation();
  const es = i18n.language === "es";
  const pts = useWordPoints();
  const ranking = useRanking();
  const weekTabs = [t("topScores.thisWeek"), t("topScores.allTime")];

  const board = es ? "camino" : "planet";
  const words = es
    ? ["mano", "cima", "mona", "mico", "manco", "camino"]
    : ["plan", "late", "tape", "pant", "plate", "planet"];
  const first = (found = 3, small = false) => (
    <Col gap={16}>
      <Tiles word={board} size={small ? "sm" : ""} />
      <MiniWords words={words} found={found} />
    </Col>
  );
  const ill = (k: string, o?: Record<string, unknown>) => t(`onboarding.${mode}.ill.${k}`, o);

  switch (mode) {
    case "lexio": {
      const [low, high] = es ? ["baila", "baliza"] : ["bail", "blazes"];
      return [
        first(),
        <Col gap={20}>
          <Tiles word={high} size="sm" />
          <Row gap={18}>
            <Col gap={8}>
              <MiniWords words={[low]} found={1} cols={1} />
              <Pill>{ill("pts", { n: pts(low) })}</Pill>
            </Col>
            <Col gap={8}>
              <MiniWords words={[high]} found={1} cols={1} />
              <Pill color={Y}>{ill("pts", { n: pts(high) })}</Pill>
            </Col>
          </Row>
        </Col>,
        <Col gap={22}>
          <Tiles
            word="sxilea"
            size="sm"
            cls={{ 0: "fake", 1: "hidden", 2: "still", 3: "dark", 4: "mirrored", 5: "lightning" }}
          />
          <Row gap={6}>
            {(["fake", "hidden", "still", "dark", "mirrored", "lightning"] as const).map((k) => (
              <Chip key={k} kind={k}>
                {t(`mechanicChips.${k}.short`)}
              </Chip>
            ))}
          </Row>
        </Col>,
        <div className="ob-modes">
          {(
            [
              ["arcade", Y],
              ["babel", O],
              ["sprint", C],
              ["daily", G],
              ["fiesta", P],
            ] as const
          ).map(([m, c]) => (
            <div key={m} className="ob-mode">
              <i style={{ "--mc": c } as React.CSSProperties}>{MODE_SYMBOL[m]}</i>
              <span>
                <b>{t(`modes.${m}`)}</b>
                <small>{t(`modes.hints.${m}`)}</small>
              </span>
            </div>
          ))}
        </div>,
        <Row gap={16}>
          <div className="ob-tv">
            <Pill color={Y}>{ill("room")} · KQ4T</Pill>
            <div className="ob-qr" />
          </div>
          <Col gap={8}>
            <Row gap={6}>
              <PlayerTile letter="A" color={Y} />
              <PlayerTile letter="M" color={G} rot={3} />
            </Row>
            <Row gap={6}>
              <PlayerTile letter="L" color={O} />
              <PlayerTile letter="S" color={L} rot={4} />
            </Row>
          </Col>
        </Row>,
      ];
    }

    case "arcade":
      return [
        <Col gap={16}>
          <Tiles word={board} size="sm" />
          {/* (one of them golden, as in every level) */}
          <MiniWords words={words.slice(0, 2)} found={2} golden={[words[1]]} />
          <Row gap={12}>
            <HudCard label={t("arcade.end.level")} value="4" yellow />
            <Clock secs={38} pct={58} />
            <HudCard label={t("arcade.statPoints")} value="48" sub="/45" yellow />
          </Row>
          <FakeButton foot>▲ {t("arcade.finish")}</FakeButton>
        </Col>,
        <Col gap={16}>
          <Pill color={Y}>{t("arcade.era", { era: 2 })}</Pill>
          <div className="ob-era">
            <span>4</span>
            <span>5</span>
            <span className="is-th">★</span>
          </div>
        </Col>,
        <Col gap={16}>
          <Tiles word={es ? "abla" : "able"} size="lg" points={false} cls={{ 2: "still" }} />
          <Row gap={8}>
            <Pill color={P}>{t("arcade.new")}</Pill>
            <Chip kind="still">{t("mechanicChips.still.long")}</Chip>
          </Row>
        </Col>,
        <Col gap={22}>
          <div className="ob-rule ob-rule--good">
            <span className="ob-pl">{t("arcade.ruleGood")}</span>
            <b>{t("arcade.rules.longCombo.name")}</b>
            <small>{ill("goodDesc")}</small>
          </div>
          <div className="ob-rule ob-rule--bad">
            <span className="ob-pl">{t("arcade.ruleBad")}</span>
            <b>{t("arcade.rules.noHints.name")}</b>
            <small>{ill("badDesc")}</small>
          </div>
        </Col>,
        // The golden word: its prize, its seconds and its golden hints
        <Col gap={18}>
          <MiniWords words={[words[4]]} found={1} cols={1} golden={[words[4]]} />
          <Row gap={8}>
            <Pill color={P}>{ill("goldenPoints")}</Pill>
            <Pill>{ill("goldenGoal")}</Pill>
            <Pill>{ill("goldenBar")}</Pill>
          </Row>
        </Col>,
        // The bar as it is: the field filling with yellow stripes, then the
        // board in MODO LEXIO
        <Col gap={12}>
          <div className="ob-lexfield" style={{ "--p": 72 } as React.CSSProperties}>
            <span>{ill("typeHere")}</span>
            <em>{t("arcade.combo", { n: 3 })}</em>
          </div>
          <Arrow />
          <LexioScene ribbon={t("arcade.lexioMode", { x: 2 })} pill="×2 · 8 s" />
        </Col>,
        // SÚPER LEXIO: in MODO LEXIO the bar charges again (red, at the
        // bottom); full in time, the next step's colour
        <Col gap={12}>
          <LexioScene ribbon={t("arcade.lexioMode", { x: 2 })} pill="×2 · 4 s" charge={85} small />
          <Arrow />
          <LexioScene ribbon={t("arcade.superMode", { x: 4 })} pill={t("arcade.superPill", { x: 4, s: 10 })} super />
        </Col>,
        <Col gap={18}>
          <Row gap={10}>
            <Clock secs={90} pct={100} />
            <Arrow />
            <Clock secs={84} pct={93} color={Y} />
          </Row>
          <Row gap={8}>
            <Pill color={HINT}>{ill("hint")}</Pill>
          </Row>
        </Col>,
        ranking(["4.210", "3.980", "3.415", "3.120", "2.874"], weekTabs),
      ];

    case "infinite":
      return [
        first(2),
        <Col gap={18}>
          <Row gap={12}>
            <HudCard label={t("arcade.end.level")} value="7" />
            <Clock secs={52} pct={62} />
            <HudCard label={t("arcade.statPoints")} value="41" sub="/38" yellow />
          </Row>
          <div className="ob-bar ob-bar--goal">
            <i />
            <u />
          </div>
        </Col>,
        <Col gap={12}>
          <Row gap={8}>
            <Pill>{ill("plus", { n: 1 })}</Pill>
            <Pill>+2</Pill>
            <Pill color={Y}>+3</Pill>
          </Row>
          <Pill color={G}>{ill("all")}</Pill>
        </Col>,
        <Col gap={18}>
          <Tiles word="cabaa" cls={{ 0: "common", 3: "common" }} />
          <Pill color={TIP}>{ill("useful")}</Pill>
        </Col>,
        <Row gap={8}>
          <Clock secs={90} pct={100} />
          <Arrow />
          <Clock secs={88} pct={97} />
          <Arrow />
          <Clock secs={85} pct={94} color={Y} />
        </Row>,
        <Col gap={18}>
          <Tiles
            word="slaieb"
            size="sm"
            cls={{ 0: "still", 1: "dark", 2: "fake", 3: "hidden", 4: "mirrored" }}
          />
          <Row gap={6}>
            {(["still", "dark", "fake", "hidden", "mirrored", "first"] as const).map((k) => (
              <Chip key={k} kind={k}>
                {t(`mechanicChips.${k}.short`)}
              </Chip>
            ))}
          </Row>
        </Col>,
        ranking(
          [87, 74, 69, 61, 58].map((n) => ill("lv", { n })),
          weekTabs,
        ),
      ];

    case "babel": {
      const b = (k: string, o?: Record<string, unknown>) => t(`onboarding.babel.ill.${k}`, o);
      const fork = (n: number) => (
        <div>
          <span>{n}</span>
          <span className="is-elite">
            {STAR} {b("elite")}
          </span>
        </div>
      );
      return [
        <Col gap={14}>
          <span className="screen-ribbon screen-ribbon--babel ob-ribbon">{b("floor", { n: 1 })}</span>
          {first()}
        </Col>,
        <div className="ob-tw">
          <span className="is-next">{b("floor", { n: 1 })} ▲</span>
          <span>2</span>
          <span>3</span>
          <span className="is-shop">$ {b("shop")}</span>
          <span className="ob-fork">↖ {b("fork")} ↗</span>
          {fork(4)}
          <span>5</span>
          <span>6</span>
          <span className="is-ev">? {b("event")}</span>
          <span>7</span>
          <span className="ob-fork">↖ {b("fork")} ↗</span>
          {fork(8)}
          <span>9</span>
          <span className="is-shop">$ {b("shop")}</span>
          <span className="is-boss">
            {CROWN} {b("boss")}
          </span>
        </div>,
        <Col gap={18}>
          <Row gap={12}>
            <HudCard label={t("babel.floor")} value="3" yellow />
            <Clock secs={31} pct={46} color={Y} />
            <HudCard label={t("arcade.statPoints")} value="48" sub="/45" yellow />
          </Row>
          <Row gap={10}>
            <FakeButton foot>▲ {b("climb")}</FakeButton>
            <FakeButton ghost>{b("keep")}</FakeButton>
          </Row>
        </Col>,
        <Row gap={14}>
          <div className="ob-bcard">
            <i>
              <HeartIcon />
            </i>
            <small>{b("adv")}</small>
            <b>{t("babel.cards.secondLife.name")}</b>
            <span>{b("advDesc")}</span>
          </div>
          <div className="ob-bcard is-pact">
            <i>{DIAMOND}</i>
            <small>{b("pact")}</small>
            <b>{t("babel.cards.glass.name")}</b>
            <span>{b("pactDesc")}</span>
          </div>
        </Row>,
        <Col gap={20}>
          <Row gap={8}>
            <Pill color={Y}>$</Pill>
            <span className="ob-big">+4</span>
          </Row>
          <Row gap={14}>
            <span className="screen-ribbon screen-ribbon--babel ob-ribbon">{b("shop")}</span>
            <span className="screen-ribbon screen-ribbon--event ob-ribbon" style={{ rotate: "2deg" }}>
              {b("event")}
            </span>
          </Row>
        </Col>,
        <Col gap={16}>
          <span className="screen-ribbon screen-ribbon--boss ob-ribbon">{t("babel.bosses.thief.name")}</span>
          <div className="ob-hp">
            <div>
              <i />
              <u style={{ left: "66%" }} />
              <u style={{ left: "33%" }} />
            </div>
          </div>
          <Pill>{t("babel.bosses.thief.desc")}</Pill>
        </Col>,
        <div className="ob-calc">
          <span className="ob-pl">{b("breakdown")}</span>
          {(
            [
              ["words", "512"],
              ["time", "146"],
              ["floors", "450"],
              ["coins", "84"],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <span>{b(k)}</span>
              <span>{v}</span>
            </div>
          ))}
          <div className="is-x">
            <span>{b("pacts")}</span>
            <span>×1,8</span>
          </div>
          <div className="is-total">
            <span>{b("score")}</span>
            <span>2.145</span>
          </div>
        </div>,
        ranking(["★ 4.210", "10 · 3.980", "10 · 3.415", "9 · 3.120", "8 · 2.145"], weekTabs),
      ];
    }

    case "daily": {
      const dw = es ? ["aire", "odia", "dora", "radio", "adios", "diario"] : ["laid", "dial", "lady", "idly", "daily"];
      return [
        <Col gap={20}>
          <span className="howto-chip howto-chip--daily">{t("dailyChallenge.challengeNumber", { number: 123 })}</span>
          <Tiles word={es ? "diario" : "daily"} size="lg" />
        </Col>,
        <Col gap={18}>
          <Row gap={12}>
            <HudCard label={ill("challenge")} value="#123" yellow />
            <Clock secs={64} pct={70} />
          </Row>
          <MiniWords words={dw} found={3} />
        </Col>,
        <Col gap={20}>
          <Row gap={6}>
            <Pill color={Y}>{t("difficulties.medium")}</Pill>
            <Pill>{ill("letters", { n: 7 })}</Pill>
            <Pill>{ill("words", { n: 18 })}</Pill>
          </Row>
          <Row gap={8}>
            <Chip kind="fake">{t("mechanicChips.fake.long")}</Chip>
            <Chip kind="hidden">{t("mechanicChips.hidden.long")}</Chip>
          </Row>
        </Col>,
        ranking(["412", "398", "371", "355", "340"], [t("dailyChallenge.challengeNumber", { number: 123 })]),
      ];
    }

    case "sprint":
      return [
        // (the golden letter: C in Spanish, L in English; its words, golden)
        <Col gap={16}>
          <Tiles word={board} cls={es ? { 0: "gold-letter" } : { 1: "gold-letter" }} />
          <MiniWords words={words} found={5} golden={words.filter((w) => w.includes(es ? "c" : "l"))} />
        </Col>,
        <Col gap={18}>
          <Row gap={12}>
            <HudCard label={t("common.level").toUpperCase()} value="1" />
            <Clock secs={150} pct={100} />
          </Row>
          <Pill color={C}>{t("sprint.needWords", { n: 5 })}</Pill>
          <Arrow />
          <Pill color={Y}>{`${t("sprint.level", { n: 2 })}`}</Pill>
        </Col>,
        <Col gap={14}>
          {(
            [
              [1, 5, 10],
              [4, 6, 40],
              [8, 8, 80],
            ] as const
          ).map(([level, need, pct]) => (
            <Row key={level} gap={6}>
              <Pill>{t("sprint.level", { n: level })}</Pill>
              <Pill color={C}>{t("sprint.needWords", { n: need })}</Pill>
              <Pill color={Y}>+{pct} %</Pill>
            </Row>
          ))}
        </Col>,
        <Row gap={18}>
          <Col gap={8}>
            <Row gap={4}>
              <PlayerTile letter="A" color={Y} />
              <PlayerTile letter="M" color={G} rot={3} />
            </Row>
            <Pill color={G}>{t("sprint.kinds.coop")}</Pill>
          </Col>
          <Col gap={8}>
            <Row gap={4}>
              <PlayerTile letter="L" color={O} />
              <PlayerTile letter="S" color={L} rot={4} />
            </Row>
            <Pill color={C}>{t("sprint.kinds.versus")}</Pill>
          </Col>
        </Row>,
        ranking(["2.310", "1.985", "1.720", "1.540", "1.265"], weekTabs),
      ];

    case "fiesta": {
      const f = (k: string) => t(`onboarding.fiesta.ill.${k}`);
      return [
        <Col gap={20}>
          <Tiles word={es ? "fiesta" : "party"} size="sm" />
          <Row gap={8}>
            <PlayerTile letter="A" color={Y} />
            <PlayerTile letter="M" color={G} rot={3} />
            <PlayerTile letter="L" color={O} />
            <PlayerTile letter="S" color={L} rot={4} />
          </Row>
        </Col>,
        <div className="ob-screens">
          <div className="ob-tv">
            <Pill color={P}>KQ4T</Pill>
            <div className="ob-qr" />
          </div>
          <div className="ob-ph">
            <PlayerTile letter="A" color={Y} />
          </div>
          <div className="ob-ph">
            <PlayerTile letter="M" color={G} rot={3} />
          </div>
        </div>,
        <Col gap={20}>
          <div className="ob-wheel" />
          <Row gap={8}>
            <Pill>{t("fiesta.games.existe.name")}</Pill>
            <Pill color={P}>{t("fiesta.games.patata.name")}</Pill>
          </Row>
        </Col>,
        <Col gap={16}>
          <Row gap={6}>
            <Pill color={G}>{t("fiesta.team.juntos")}</Pill>
            <Pill color={Y}>{t("fiesta.team.todos")}</Pill>
          </Row>
          <Row gap={18}>
            <Col gap={8}>
              <Row gap={4}>
                <PlayerTile letter="A" color={Y} />
                <PlayerTile letter="M" color={G} rot={3} />
              </Row>
              <Pill color={G}>{f("everyone")}</Pill>
            </Col>
            <Col gap={8}>
              <PlayerTile letter="L" color={O} />
              <Pill color={Y}>{f("first")}</Pill>
            </Col>
          </Row>
        </Col>,
        <Col gap={20}>
          <Row gap={6}>
            <Pill color={Y}>{t("fiesta.mod.doble.name")}</Pill>
            <Pill color={C}>{t("fiesta.mod.expres.name")}</Pill>
            <Pill color={L}>{t("fiesta.mod.remontada.name")}</Pill>
          </Row>
          <span className="screen-ribbon screen-ribbon--pink ob-ribbon">{f("faster")}</span>
        </Col>,
        <div className="ob-podium">
          {(
            [
              ["M", G, 3, 72, 2],
              ["A", Y, -4, 92, 1],
              ["L", O, 4, 58, 3],
            ] as const
          ).map(([l, c, r, h, n]) => (
            <div key={n}>
              <PlayerTile letter={l} color={c} rot={r} />
              <span className={`ob-podium__b ob-podium__b--${n}`} style={{ height: `calc(var(--pod-u, 1px) * ${h})` }}>
                {n}
              </span>
            </div>
          ))}
        </div>,
      ];
    }
  }
}

/** A piece of the game in MODO LEXIO (or SÚPER): the page behind, and the
 *  box with its bulbs */
function LexioScene({
  ribbon,
  pill,
  charge,
  small,
  super: isSuper,
}: {
  ribbon: string;
  pill: string;
  /** The charge towards SÚPER LEXIO (0–100) */
  charge?: number;
  small?: boolean;
  super?: boolean;
}) {
  return (
    <div className={`ob-lexscene ${isSuper ? "is-super" : ""} ${small ? "is-small" : ""}`}>
      <div className="ob-lexscene__box">
        <LexioBulbs tier={isSuper ? 2 : 1} small />
        <b className="ob-lexscene__ribbon">{ribbon}</b>
        <div className="ob-lexscene__field">
          <em>{pill}</em>
          {charge != null && <u style={{ "--c": charge } as React.CSSProperties} />}
        </div>
      </div>
    </div>
  );
}
