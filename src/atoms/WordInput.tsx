import { useRef, useEffect, forwardRef, useImperativeHandle } from "react";
import { useTranslation } from "react-i18next";

import useInputResponse from "../hooks/useInputResponse";
import useMobileUserAgent from "../hooks/useMobileUserAgent";
import useAutoKeyboardFocus from "../hooks/useAutoKeyboardFocus";
import { focusInputWithoutScroll } from "../utils/mobileKeyboard";

export type WordInputHandle = {
  /** Focus the input (on mobile this opens the device keyboard) */
  focus: () => void;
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
  /** Shake and sounds on Enter (off on a room's phones: they are silent
   *  and show their own feedback) */
  feedback?: boolean;
  /** …only the shake (a room's player: the sound is the host's) */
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
    const {
      animateError,
      animateSuccess,
      animateRepeated,
      handleKeyDownWithShake,
    } = useInputResponse(possibleWords, inputWord, correctWords, handleKeyDown, quiet);

    useImperativeHandle(
      ref,
      () => ({ focus: () => inputRef.current?.focus({ preventScroll: true }) }),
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
        className={`${className} ${animateError ? "animate-error" : ""} ${animateSuccess ? "animate-success" : ""} ${animateRepeated ? "animate-repeated" : ""}`}
        placeholder={placeholder ?? t("game.inputWord")}
        value={inputWord}
        onChange={handleChange}
        onKeyDown={feedback ? handleKeyDownWithShake : handleKeyDown}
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
