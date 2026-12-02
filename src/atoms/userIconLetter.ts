/**
 * Letter icons: a player's tile can carry any letter (on any colour). Stored
 * as "ltr" + the letter (only letters fit in the column: Ñ is "ltrEnye").
 */
export const ICON_LETTERS = [..."ABCDEFGHIJKLMNÑOPQRSTUVWXYZ"];

const PREFIX = "ltr";

export const letterIcon = (letter: string) =>
  PREFIX + (letter === "Ñ" ? "Enye" : letter.toUpperCase());

/** The letter of a letter icon (null: a drawing) */
export function iconLetter(icon: string | null | undefined): string | null {
  if (!icon || !icon.startsWith(PREFIX)) return null;
  const rest = icon.slice(PREFIX.length);
  if (rest === "Enye") return "Ñ";
  return /^[A-Z]$/.test(rest) ? rest : null;
}
