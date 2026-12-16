import { useRef, useEffect, useLayoutEffect, forwardRef, useImperativeHandle } from "react";
import { useTranslation } from "react-i18next";

import useInputResponse from "../hooks/useInputResponse";
import useMobileUserAgent from "../hooks/useMobileUserAgent";
import useAutoKeyboardFocus from "../hooks/useAutoKeyboardFocus";
import { focusInputWithoutScroll } from "../utils/mobileKeyboard";
import { acceptTyping, type LetterCounts } from "../domain/keyboardLetters";

export type WordInputHandle = {
  /** Focus the input (on mobile this opens the device keyboard) */
  focus: () => void;
  /** LEXIO's keyboard: a letter, ⌫, ENVIAR */
  type: (letter: string) => void;
  backspace: () => void;
  submit: () => void;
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
  /** Letters that can be typed, from any keyboard (null / missing: any) */
  letters?: LetterCounts;
  /** LEXIO's keyboard types here: the device keyboard never opens */
  ownKeyboard?: boolean;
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
      letters = null,
      ownKeyboard = false,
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
      triggerAnimateErrpr,
    } = useInputResponse(possibleWords, inputWord, correctWords, handleKeyDown);

    // What the field holds, also between two letters typed before React
    // has drawn the first one
    const valueRef = useRef(inputWord);
    useLayoutEffect(() => {
      valueRef.current = inputWord;
    }, [inputWord]);

    /** A new value from any keyboard: refused if it uses letters the
     *  board doesn't have (or has used up) */
    const change = (next: string) => {
      next = next.toLowerCase();
      if (!acceptTyping(valueRef.current, next, letters)) {
        triggerAnimateErrpr();
        return;
      }
      valueRef.current = next;
      handleChange({ target: { value: next } } as React.ChangeEvent<HTMLInputElement>);
    };
    const onKeyDown = feedback ? handleKeyDownWithShake : handleKeyDown;
    const latest = useRef({ change, onKeyDown, disabled });
    latest.current = { change, onKeyDown, disabled };

    useImperativeHandle(
      ref,
      () => ({
        focus: () => inputRef.current?.focus({ preventScroll: true }),
        type: (letter) => {
          if (!latest.current.disabled) latest.current.change(valueRef.current + letter);
        },
        backspace: () => {
          if (!latest.current.disabled && valueRef.current)
            latest.current.change(valueRef.current.slice(0, -1));
        },
        submit: () => {
          if (latest.current.disabled) return;
          latest.current.onKeyDown({
            key: "Enter",
            repeat: false,
            preventDefault: () => {},
            stopPropagation: () => {},
          } as unknown as React.KeyboardEvent<HTMLInputElement>);
        },
      }),
      [],
    );

    // Desktop: keep the input focused while the round runs
    useEffect(() => {
      if (!disabled && !isMobile && !ownKeyboard) {
        inputRef.current?.focus();
      }
    }, [percentage, disabled, isMobile, ownKeyboard]);

    useAutoKeyboardFocus(inputRef, isMobile, !disabled && !ownKeyboard);

    return (
      <input
        type="text"
        data-fx-source
        className={`${className} ${animateError ? "animate-error" : ""} ${animateSuccess ? "animate-success" : ""} ${animateRepeated ? "animate-repeated" : ""}`}
        placeholder={placeholder ?? t("game.inputWord")}
        value={inputWord}
        onChange={(e) => change(e.target.value)}
        onKeyDown={onKeyDown}
        disabled={disabled}
        ref={inputRef}
        autoFocus={!isMobile && !ownKeyboard}
        // LEXIO's keyboard: the field only shows the word (no device
        // keyboard, no focus, no caret)
        readOnly={ownKeyboard}
        tabIndex={ownKeyboard ? -1 : undefined}
        inputMode={ownKeyboard ? "none" : undefined}
        onFocus={ownKeyboard ? (e) => e.currentTarget.blur() : undefined}
        // Mobile: re-focusing after the keyboard was closed must not shift
        // the page
        onTouchEnd={isMobile && !ownKeyboard ? focusInputWithoutScroll : undefined}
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
