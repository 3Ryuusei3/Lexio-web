import {
  useState,
  useRef,
  Dispatch,
  SetStateAction,
  useMemo,
  KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { submitWordRequest, submitFeedback } from "../services/wordRequests";
import { showToast } from "./Toast";
import SegmentedTabs from "./SegmentedTabs";
import Word from "../types/Word";
import closeIcon from "../assets/close.svg";

interface WordFeedbackModalProps {
  isOpen: boolean;
  setModalOpen: Dispatch<SetStateAction<boolean>>;
  lastLevelWords: Word[];
  difficulty: string;
  roomName?: string;
}

type FeedbackKind = "word" | "feedback";
type WordAction = "add" | "remove";
/** A word sent from this window: listed in it (`ok`: it has arrived) */
interface SentWord {
  word: string;
  action: WordAction;
  ok: boolean;
}
const MAX_FEEDBACK_LENGTH = 1000;

/**
 * "¿Falta algo?": report a word (add / remove) or send general feedback
 * about the game. Both go to the `requests` table (type word / feedback).
 * It stays open until the player closes it: a word sent goes to the list and
 * the input is empty again (never disabled: that closes a phone's keyboard),
 * so several go one after another.
 */
export default function WordFeedbackModal({
  isOpen,
  setModalOpen,
  lastLevelWords,
  difficulty,
  roomName,
}: WordFeedbackModalProps) {
  const { t } = useTranslation();
  const wordInputRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<FeedbackKind>("word");
  const [word, setWord] = useState("");
  const [action, setAction] = useState<WordAction>("add");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sent, setSent] = useState<SentWord[]>([]);
  const [feedbackSent, setFeedbackSent] = useState(false);
  const received = sent.filter((s) => s.ok).length;
  // Which opening of the window this is: a word that fails once it's closed
  // doesn't come back to the input
  const openingRef = useRef(0);

  const originalWord = useMemo(() => {
    if (!lastLevelWords || lastLevelWords.length === 0) return "";
    const longestWord = lastLevelWords.reduce(
      (longest, current) =>
        current.word.length > longest.word.length ? current : longest,
      lastLevelWords[0],
    );
    return longestWord.word;
  }, [lastLevelWords]);

  const handleClose = () => {
    openingRef.current++;
    setModalOpen(false);
    setWord("");
    setAction("add");
    setMessage("");
    setKind("word");
    setSent([]);
    setFeedbackSent(false);
  };

  const sendWord = async () => {
    const value = word.trim().toLowerCase();
    if (!value) {
      showToast(t("wordFeedback.errorEmpty"), "error");
      return;
    }
    const same = (s: SentWord) => s.word === value && s.action === action;
    if (sent.some(same)) {
      showToast(t("wordFeedback.already"), "error");
      return;
    }
    const opening = openingRef.current;
    setSent((list) => [...list, { word: value, action, ok: false }]);
    setWord("");
    const error = await submitWordRequest({
      word: value,
      difficulty,
      originalWord: originalWord.toLowerCase(),
      action,
      roomName,
    }).then(
      (res) => res.error,
      (err: unknown) => err ?? true,
    );
    if (error) {
      showToast(t("wordFeedback.errorSubmit"), "error");
      console.error("Error submitting request:", error);
    }
    if (opening !== openingRef.current) return;
    setSent((list) =>
      error ? list.filter((s) => !same(s)) : list.map((s) => (same(s) ? { ...s, ok: true } : s)),
    );
    // Not sent: back to the input, unless the next one is being written
    if (error) setWord((now) => now || value);
  };

  const sendFeedback = async () => {
    if (!message.trim()) {
      showToast(t("wordFeedback.errorEmptyFeedback"), "error");
      return;
    }
    const opening = openingRef.current;
    setIsSubmitting(true);
    try {
      const { error } = await submitFeedback({
        message: message.trim().slice(0, MAX_FEEDBACK_LENGTH),
        difficulty,
        roomName,
      });
      if (error) throw error;
      showToast(t("wordFeedback.successFeedback"), "success");
      if (opening === openingRef.current) {
        setMessage("");
        setFeedbackSent(true);
      }
    } catch (err) {
      showToast(t("wordFeedback.errorSubmit"), "error");
      console.error("Error submitting request:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = () => void (kind === "word" ? sendWord() : sendFeedback());

  const handleModalKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Enter") return;
    e.stopPropagation();
    // Enter sends from the word input; in the textarea it's a new line
    if (e.target !== wordInputRef.current) return;
    e.preventDefault();
    if (!e.repeat) handleSubmit();
  };

  if (!isOpen) {
    return null;
  }

  return createPortal(
    <div
      className="modal open"
      onKeyDown={handleModalKeyDown}
      onClick={handleClose}
    >
      <div
        className="modal__content modal__content--steps feedback-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("wordFeedback.title")}
      >
        <button
          type="button"
          className="modal__close btn btn--lost btn--xs"
          onClick={handleClose}
          aria-label={t("common.close")}
        >
          <img src={closeIcon} alt="close" width={16} height={16} />
        </button>
        <h2 className="won">{t("wordFeedback.title")}</h2>
        <SegmentedTabs
          tabs={[
            { key: "word", label: t("wordFeedback.tabWord") },
            { key: "feedback", label: t("wordFeedback.tabFeedback") },
          ]}
          active={kind}
          onChange={setKind}
        />

        {/* Both tabs stacked in the same space: the modal keeps the taller
            one's height, so it doesn't grow when switching */}
        <div className="feedback-modal__panels">
          <div
            className={`v-section gap-sm feedback-modal__body ${kind === "word" ? "is-active" : ""}`}
            aria-hidden={kind !== "word"}
          >
            <h4 className="highlight">{t("wordFeedback.modalDescription")}</h4>
            <input
              ref={wordInputRef}
              type="text"
              placeholder={t("wordFeedback.inputPlaceholder")}
              value={word}
              onChange={(e) => setWord(e.target.value)}
              enterKeyHint="send"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
            />

            <div className="custom-radio-group">
              <label className="custom-radio">
                <input
                  type="radio"
                  name="action"
                  value="add"
                  checked={action === "add"}
                  onChange={() => setAction("add")}
                />
                <span>{t("wordFeedback.actionAdd")}</span>
              </label>
              <label className="custom-radio">
                <input
                  type="radio"
                  name="action"
                  value="remove"
                  checked={action === "remove"}
                  onChange={() => setAction("remove")}
                />
                <span>{t("wordFeedback.actionRemove")}</span>
              </label>
            </div>

            {sent.length > 0 && (
              <div className="feedback-modal__sent" aria-live="polite">
                {/* (thanked once they're in: before, on their way) */}
                <strong>
                  {received ? t("wordFeedback.sent", { count: received }) : t("wordFeedback.submitting")}
                </strong>
                <ul>
                  {[...sent].reverse().map((s) => (
                    <li
                      key={`${s.action}-${s.word}`}
                      className={`${s.action === "add" ? "is-add" : "is-remove"} ${s.ok ? "" : "is-going"}`}
                    >
                      {s.ok ? "✓ " : ""}
                      {t(s.action === "add" ? "wordFeedback.actionAdd" : "wordFeedback.actionRemove")}: {s.word}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <h6 className="highlight txt-center">
              {action === "remove"
                ? t("wordFeedback.removeWarning")
                : difficulty !== "hard"
                  ? t("wordFeedback.addWarningNotHard")
                  : t("wordFeedback.addWarningHard")}
            </h6>
          </div>
          <div
            className={`v-section gap-sm feedback-modal__body ${kind === "feedback" ? "is-active" : ""}`}
            aria-hidden={kind !== "feedback"}
          >
            <h4 className="highlight">
              {t("wordFeedback.feedbackDescription")}
            </h4>
            <textarea
              className="feedback-modal__textarea"
              placeholder={t("wordFeedback.feedbackPlaceholder")}
              value={message}
              maxLength={MAX_FEEDBACK_LENGTH}
              rows={5}
              onChange={(e) => setMessage(e.target.value)}
              disabled={isSubmitting}
            />
            <small className="feedback-modal__counter">
              {message.length}/{MAX_FEEDBACK_LENGTH}
            </small>
          </div>
        </div>

        <div className="modal__footer">
          <button onClick={handleClose} className="btn btn--ghost">
            {t(sent.length || feedbackSent ? "common.close" : "wordFeedback.cancel")}
          </button>
          <button
            // (the tap doesn't take the focus from the input: on phones the
            // keyboard stays up for the next word)
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="btn modal__primary"
          >
            {isSubmitting
              ? t("wordFeedback.submitting")
              : t("wordFeedback.submit")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
