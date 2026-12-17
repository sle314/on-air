/** One line of a highlights popover, its text formatted on the server. */
export interface PanelRow {
  key: string;
  kind: "song" | "episode";
  href: string;
  text: string;
  /** A song's credit, when the list mixes artists. */
  byline?: string;
  /** Shown on hover: an episode's title, which in one show's stats mostly repeats its name. */
  hint?: string;
  value?: string;
}
