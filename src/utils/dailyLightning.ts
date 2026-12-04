import type DailyChallenge from "../types/DailyChallenge";

/**
 * RELÁMPAGO in the daily challenge: the challenges table has no column for
 * it, so it comes from the challenge's number (the same for everyone): one
 * day in three, when the day has at most one other challenge.
 */
export function dailyHasLightning(c: DailyChallenge): boolean {
  const others = [
    c.has_hidden_letter,
    c.has_fake_letter,
    c.has_dark_mode,
    c.has_still_mode,
    c.has_first_letter,
  ].filter(Boolean).length;
  return c.challenge_number % 3 === 0 && others <= 1;
}
