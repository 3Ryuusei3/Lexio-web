import { useRef, useEffect, forwardRef, useImperativeHandle } from "react";
import { useTranslation } from "react-i18next";

import useInputResponse from "../hooks/useInputResponse";
import useMobileUserAgent from "../hooks/useMobileUserAgent";
import useAutoKeyboardFocus from "../hooks/useAutoKeyboardFocus";
import { focusInputWithoutScroll } from "../utils/mobileKeyboard";
import { answerFx, clearAnswer, quickFx, type Answer } from "../utils/answerFx";

export type WordInputHandle = {
  /** Focus the input (on mobile this opens the device keyboard) */
  focus: () => void;
  /** Shows how a word went (without `feedback`, whoever checks it) */
  answer: (word: string, kind: Answer) => void;
  /** A right word, where they show apart: its stamp if it was a quick one */
  quick: () => void;
};

interface WordInputProps {
  inputWord: string;
  handleChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  possibleWords: string[];
  correctWords: string[];
  percentage: number;
  /** Not used any more (the hit sound plays from the word list) */
  volume?: number;
  /** Instead of "introduce la palabra" */
  placeholder?: string;
  /** Off (nothing to type); by default when the clock is at 0 */
  disabled?: boolean;
  /** By default "mx-auto mt-auto" */
  className?: string;
  /** What a word sent gets (utils/answerFx) and its sounds, on Enter (off on
   *  a room's phones: they are silent and show their own feedback) */
  feedback?: boolean;
  /** …without sounds (a room's player: they are the host's) */
  quiet?: boolean;
}

const WordInput = forwardRef<WordInputHandle, WordInputProps>(
  function WordInput(
    {
      inputWord,
      handleChange,
      handleKeyDown,
      possibleWords,
      correctWords,
      percentage,
      placeholder,
      disabled = percentage === 0,
      className = "mx-auto mt-auto",
      feedback = true,
      quiet = false,
    },
    ref,
  ) {
    const { t } = useTranslation();
    const inputRef = useRef<HTMLInputElement>(null);
    const isMobile = useMobileUserAgent();
    const sendAndAnswer = useInputResponse(possibleWords, inputWord, correctWords, handleKeyDown, quiet);

    useImperativeHandle(
      ref,
      () => ({
        focus: () => inputRef.current?.focus({ preventScroll: true }),
        answer: (word, kind) => answerFx(inputRef.current, word, kind),
        quick: () => quickFx(inputRef.current),
      }),
      [],
    );

    // Desktop: keep the input focused while the round runs
    useEffect(() => {
      if (!disabled && !isMobile) {
        inputRef.current?.focus();
      }
    }, [percentage, disabled, isMobile]);

    useAutoKeyboardFocus(inputRef, isMobile, !disabled);

    return (
      <input
        type="text"
        data-fx-source
        className={className}
        placeholder={placeholder ?? t("game.inputWord")}
        value={inputWord}
        onChange={(e) => {
          clearAnswer();
          handleChange(e);
        }}
        onKeyDown={feedback ? sendAndAnswer : handleKeyDown}
        disabled={disabled}
        ref={inputRef}
        autoFocus={!isMobile}
        // Mobile: re-focusing after the keyboard was closed must not shift
        // the page
        onTouchEnd={isMobile ? focusInputWithoutScroll : undefined}
        // Device keyboard: "send" key, no corrections or capitals
        enterKeyHint="send"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
      />
    );
  },
);

export default WordInput;
