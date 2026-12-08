/**
 * Typing a word on a phone in FIESTA: the app's input row and the space it
 * keeps for the device keyboard (same pieces as the game screen). Enter
 * sends; the host's verdict on the last word shows under it.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import KeyboardReserve from "../../atoms/KeyboardReserve";
import useMobileLayout from "../../hooks/useMobileLayout";
import { focusInputWithoutScroll, primeMobileKeyboard } from "../../utils/mobileKeyboard";
import { cleanWord, type Attempt } from "../../modes/fiesta/games2";
import useFiestaStore from "../../store/useFiestaStore";
import type { FiestaGameId } from "../../modes/fiesta/types";

/** Games typed on the phone: its keyboard comes up with «¡ENTENDIDO!» */
export const TYPING_GAMES = new Set<FiestaGameId>([
  "desorden",
  "sinLaE",
  "bailan",
  "patata",
  "masLarga",
  "tictac",
  "mentira",
  "compartir",
  "memoriza",
  "destapa",
  "escalera",
  "lexidle",
]);
/** Typing games where everyone types all along: the phone keeps the
 *  keyboard's space for the whole game (FiestaPhone), not only while the
 *  input is there. The rest (COMPARTIR's typist, AHORCADO's «solve») keep
 *  it with the input */
export const KEEPS_KEYBOARD = new Set<FiestaGameId>([...TYPING_GAMES].filter((g) => g !== "compartir"));

interface Props {
  send: (word: string) => void;
  meId: number;
  disabled?: boolean;
  /** Letter that can't be typed (SIN LA E): refused at once */
  banned?: string;
  placeholder?: string;
}

export default function WordEntry({ send, meId, disabled = false, banned, placeholder }: Props) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [local, setLocal] = useState<string | null>(null);
  const game = useFiestaStore((s) => s.game);
  const last = useFiestaStore(
    (s) => ((s.play.x as { last?: Record<number, Attempt> } | undefined)?.last ?? {})[meId],
  );

  // Keep the keyboard up between words
  useEffect(() => {
    if (!disabled) inputRef.current?.focus({ preventScroll: true });
  }, [disabled]);
  // …and between rounds of the same game: the hidden input holds it (the
  // focus moves while the input is still there, so iOS keeps it up) until
  // the next round's input takes it again
  useLayoutEffect(() => {
    const input = inputRef.current;
    return () => {
      const s = useFiestaStore.getState();
      const another = s.roundNo < s.rounds && (s.phase === "result" || s.phase === "play");
      if (input && document.activeElement === input && another) primeMobileKeyboard();
    };
  }, []);

  const submit = () => {
    const word = cleanWord(value);
    if (!word) return;
    if (banned && word.toUpperCase().includes(banned)) {
      setLocal(t("fiesta.refuse.banned", { letter: banned }));
      setValue("");
      return;
    }
    setLocal(null);
    send(word);
    setValue("");
  };

  const message = local
    ? { ok: false, text: local }
    : last
      ? {
          ok: last.ok,
          text: last.ok
            ? t("fiesta.refuse.ok", { word: last.word })
            : // (a game may say it its own way: AHORCADO's turn isn't a potato)
              t([`fiesta.games.${game}.refuse.${last.reason ?? "notWord"}`, `fiesta.refuse.${last.reason ?? "notWord"}`], {
                word: last.word,
                letter: banned ?? "",
              }),
        }
      : null;

  return (
    <div className="fiesta-entry">
      <p className={`fiesta-entry__msg ${message ? (message.ok ? "is-ok" : "is-bad") : ""}`}>
        {message?.text ?? " "}
      </p>
      <div className="babel-input-plain">
        <input
          ref={inputRef}
          type="text"
          className="mx-auto"
          placeholder={placeholder ?? t("game.inputWord")}
          value={value}
          disabled={disabled}
          onChange={(e) => setValue(e.target.value.toLowerCase())}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
          onTouchEnd={isMobile ? focusInputWithoutScroll : undefined}
          enterKeyHint="send"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
        />
      </div>
      {isMobile && !(game && KEEPS_KEYBOARD.has(game)) && (
        <KeyboardReserve onActivate={() => inputRef.current?.focus({ preventScroll: true })} />
      )}
    </div>
  );
}
