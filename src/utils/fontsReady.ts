/**
 * The game's fonts loaded (asked for explicitly: document.fonts.ready alone
 * resolves before anything on screen has asked for them). At most 1.5 s.
 */
export const fontsReady: Promise<void> = Promise.race([
  Promise.all(
    // (the digits' font only has digits: ask with one)
    [
      ['1em "Lilita One"', "A"],
      ['1em "Lilita Digits"', "0"],
    ].map(([font, text]) =>
      document.fonts ? document.fonts.load(font, text).catch(() => []) : Promise.resolve([]),
    ),
  ).then(() => undefined),
  new Promise<void>((resolve) => setTimeout(resolve, 1500)),
]);
