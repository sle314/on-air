/** The site's mark, bars of a level meter on a 32-unit square, as `app/icon.svg` draws them. */
export const MARK_SIZE = 32;
export const MARK_BAR_WIDTH = 3;
/** Each bar's colour in the colourful theme and the icons: the titles' coral, pink, violet and
 * blue, kept to that run so it doesn't read as a rainbow flag. */
export const MARK_BARS = [
  { x: 4, y: 16, height: 9, color: "#ff877f" },
  { x: 9.25, y: 11, height: 14, color: "#ff77c2" },
  { x: 14.5, y: 14, height: 11, color: "#c48cff" },
  { x: 19.75, y: 7, height: 18, color: "#86a4ff" },
  { x: 25, y: 12, height: 13, color: "#49cffc" },
] as const;
/** The colourful theme's page colour, behind the mark on the icons and link previews. */
export const MARK_BACKGROUND = "#0e0c22";
/** The colourful theme's text and muted text, for pictures drawn without the stylesheet. */
export const MARK_FOREGROUND = "#f4effe";
export const MARK_MUTED = "#bcb7e8";
