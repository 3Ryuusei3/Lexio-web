/**
 * The game's volume levels (0–1). The ear isn't linear: half the gain
 * (-6 dB) still sounds like about two thirds as loud.
 */
export const VOLUME_LOW = 0.1;
export const VOLUME_HIGH = 0.2;
/** Phones only have on / off: the device's own buttons set how loud it is */
export const VOLUME_PHONE = 0.4;

/**
 * The volume the music plays at (the start screen's as is, the rounds' mixed
 * down from it). On desktop it's above the effects': at theirs it can hardly
 * be heard.
 */
export const musicVolume = (volume: number) =>
  volume <= 0 ? 0 : volume <= VOLUME_LOW ? 0.15 : volume <= VOLUME_HIGH ? 0.3 : volume;

/** A volume saved before v4 (desktop: low 0.2, high 0.4) to today's level */
export const fromOldVolume = (volume: number) =>
  volume <= 0 ? 0 : volume <= 0.2 ? VOLUME_LOW : VOLUME_HIGH;
