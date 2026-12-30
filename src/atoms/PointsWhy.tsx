/**
 * Why a word gave more or less than another (chosen by the user among
 * mock-ups): `WordWhy`, the window of a tapped word, its letters and
 * everything that added or took points, one line each; `PointsWhy`, all the
 * round's words by reason, with the words each one had.
 */
import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { getLanguageConstants } from "../constant";
import { reasonTotals, reasonsOf, type ReasonTotal } from "../domain/wordReasons";
import { usePlayLanguage } from "../i18n/playLanguage";
import { CARD_BY_ID } from "../modes/babel/cards";
import useBabelStore from "../store/useBabelStore";
import type { WordScore, WordScores } from "../types/WordScore";
import { getDictionaryUrl } from "../utils";
import { formatMultiplier } from "./BabelCard";
import BabelGlyph from "./BabelGlyph";
import Chevron from "./Chevron";
import PointsWindow from "./PointsWindow";

const signed = (n: number) => `${n < 0 ? "−" : "+"}${Math.abs(n).toLocaleString("es-ES")}`;

/** What a reason is called and, in a few words, why it gave points */
function useReasonTexts() {
  const { t, i18n } = useTranslation();
  const cards = useBabelStore((s) => s.cards);
  const own = (id: string) => i18n.exists(`wordPoints.why.${id}`);
  return {
    name: (id: string, times?: number) =>
      (id === "goldTile"
        ? t("arcade.rules.goldTile.name")
        : own(id)
          ? t(`wordPoints.why.${id}`)
          : t(`babel.cards.${id}.name`)) + (times && times !== 1 ? ` ×${formatMultiplier(times)}` : ""),
    detail: (id: string) => {
      if (own(`${id}Detail`)) return t(`wordPoints.why.${id}Detail`);
      const card = cards.find((c) => c.id === id);
      const texts = [
        card && (card.power ?? 1) < 1 ? "descHalf" : "",
        card?.upgraded ? "descUp" : "",
        "desc",
      ].filter(Boolean);
      const key = texts.map((k) => `babel.cards.${id}.${k}`).find((k) => i18n.exists(k));
      return key ? t(key) : "";
    },
  };
}

/** A card's sign, as in the floor's window */
const Sign = ({ id }: { id: string }) =>
  CARD_BY_ID[id] ? (
    <span className={`babel-score__tile babel-score__tile--${CARD_BY_ID[id].kind}`} aria-hidden="true">
      <BabelGlyph id={id} />
    </span>
  ) : null;

export function WordWhy({ word, score, onClose }: { word: string; score: WordScore; onClose: () => void }) {
  const { t } = useTranslation();
  const language = usePlayLanguage();
  const points = getLanguageConstants(language).POINTS_PER_LETTER as Record<string, number>;
  const { name, detail } = useReasonTexts();
  return (
    <PointsWindow title={word.toUpperCase()} className="word-why" onClose={onClose}>
      <p className="word-why__tiles" style={{ "--letters": word.length } as React.CSSProperties} aria-hidden="true">
        {[...word].map((l, i) => (
          <span key={i} className={score.g || score.o?.includes(i) ? "is-gold" : undefined}>
            {l.toUpperCase()}
            <small>{points[l] ?? 0}</small>
          </span>
        ))}
      </p>
      <ul className="word-why__lines">
        {reasonsOf(score).map(([id, n, times], i) => (
          <li key={i}>
            <Sign id={id} />
            <span>
              {name(id, times)}
              {id !== "letters" && detail(id) && <small>{detail(id)}</small>}
            </span>
            <b className={n < 0 ? "is-minus" : ""}>{id === "letters" ? n : signed(n)}</b>
          </li>
        ))}
      </ul>
      <p className="points-bar word-why__total">
        <span>{t("wordPoints.why.word")}</span>
        <b>{score.p.toLocaleString("es-ES")}</b>
      </p>
      <Link className="btn btn--ghost word-why__meaning" to={getDictionaryUrl(word, language)} target="_blank" rel="noreferrer">
        {t("wordPoints.why.meaning")}
        <Chevron width={4} />
      </Link>
    </PointsWindow>
  );
}

/** The words of a reason, unless they are most of them: then, how many */
const FEW = 9;

export function PointsWhy({ scores, onClose }: { scores: WordScores; onClose: () => void }) {
  const { t } = useTranslation();
  const { name } = useReasonTexts();
  const { adds, takes } = reasonTotals(scores);
  const total = Object.values(scores).reduce((n, s) => n + s.p, 0);
  const sum = (list: ReasonTotal[]) => list.reduce((n, r) => n + r.points, 0);
  const lines = (list: ReasonTotal[]) => (
    <ul className="word-why__lines">
      {list.map((r) => {
        const few = r.id !== "letters" && r.words.length <= FEW;
        return (
          <li key={r.id}>
            <Sign id={r.id} />
            <span>
              {name(r.id)}
              <small>{t("wordPoints.why.count", { count: r.words.length })}</small>
            </span>
            <b className={r.points < 0 ? "is-minus" : ""}>{signed(r.points)}</b>
            {few && (
              <span className="word-why__words">
                {r.words.map((w) => (
                  <Fragment key={w.word}>
                    <span>
                      {w.word.toUpperCase()} <i>{signed(w.points)}</i>
                    </span>{" "}
                  </Fragment>
                ))}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
  return (
    <PointsWindow title={t("wordPoints.why.title")} className={`word-why word-why--all ${takes.length ? "" : "is-single"}`} onClose={onClose}>
      <div className="word-why__sides">
        <section>
          {takes.length > 0 && (
            <h3>
              {t("wordPoints.why.adds")} <b>{signed(sum(adds))}</b>
            </h3>
          )}
          {lines(adds)}
        </section>
        {takes.length > 0 && (
          <section>
            <h3 className="is-minus">
              {t("wordPoints.why.takes")} <b>{signed(sum(takes))}</b>
            </h3>
            {lines(takes)}
          </section>
        )}
      </div>
      <p className="points-bar word-why__total">
        <span>{t("wordPoints.why.words")}</span>
        <b>{total.toLocaleString("es-ES")}</b>
      </p>
    </PointsWindow>
  );
}
