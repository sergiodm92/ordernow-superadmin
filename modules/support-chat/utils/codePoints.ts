/** The backend counts the text in code points (an emoji is ONE), the same as the column's CHECK. */
export const SUPPORT_MESSAGE_MAX_CODE_POINTS = 4000;

/** Show the counter from here on (87.5 % of the limit). */
export const COUNTER_VISIBLE_FROM = 3500;

/** `text.length` counts UTF-16 units (an emoji is 2): `Array.from` walks the string by code points, like `[...text]`. */
export const countCodePoints = (text: string): number => Array.from(text).length;

/** The first `max` code points of `text`: never cuts an emoji in half. */
export const clampToCodePoints = (text: string, max: number = SUPPORT_MESSAGE_MAX_CODE_POINTS): string => {
  const points = Array.from(text);
  return points.length <= max ? text : points.slice(0, max).join("");
};
