import type { PanelRow } from "@/stats/panel-row";

export const panelListView = (rows: PanelRow[]) =>
  rows.map((row) => ({ ...row, song: row.kind === "song" }));
