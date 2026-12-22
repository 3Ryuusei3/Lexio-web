import { useTranslation } from "react-i18next";

/** Letters of a code */
export const ROOM_CODE_LENGTH = 6;

/** A room's code (and, in the installed app, its QR: the phone's camera app
 *  would open the link in the browser, outside the app) */
export default function RoomCodeField({
  id,
  value,
  disabled = false,
  onChange,
  onEnter,
  onScan,
  tiles = false,
}: {
  id?: string;
  value: string;
  disabled?: boolean;
  onChange: (code: string) => void;
  onEnter: () => void;
  /** Shows the scanner's button */
  onScan?: () => void;
  /** As six letter tiles (the real field, unseen, over them) */
  tiles?: boolean;
}) {
  const { t } = useTranslation();
  const input = (
    <input
      id={id}
      type="text"
      placeholder={t("gameStart.roomCode")}
      aria-label={t("gameStart.roomCode")}
      value={value}
      disabled={disabled}
      maxLength={ROOM_CODE_LENGTH}
      autoCapitalize="characters"
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      enterKeyHint="go"
      onChange={(e) =>
        onChange(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
      }
      onKeyDown={(e) => {
        if (e.key === "Enter") onEnter();
      }}
    />
  );
  return (
    <div className="room-code-field">
      {tiles ? (
        <div className="room-code-tiles">
          {input}
          {Array.from({ length: ROOM_CODE_LENGTH }, (_, i) => (
            <span
              key={i}
              aria-hidden="true"
              className={`room-code-tiles__tile ${value[i] ? "is-filled" : ""} ${
                i === Math.min(value.length, ROOM_CODE_LENGTH - 1)
                  ? "is-next"
                  : ""
              }`}
            >
              {value[i]}
            </span>
          ))}
        </div>
      ) : (
        input
      )}
      {onScan && (
        <button
          type="button"
          className="btn btn--sm room-code-field__scan"
          disabled={disabled}
          onClick={onScan}
          aria-label={t("gameStart.scanQr")}
          title={t("gameStart.scanQr")}
        >
          {/* camera icon */}
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M9 3 7.2 5H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.2L15 3H9zm3 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"
            />
          </svg>
        </button>
      )}
    </div>
  );
}
