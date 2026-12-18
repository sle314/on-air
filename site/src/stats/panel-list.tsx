import { panelListView } from "@/stats/panel-list.helpers";
import {
  PanelByline,
  PanelEpisodeLink,
  PanelRowItem,
  PanelRows,
  PanelRowValue,
  PanelSongLink,
  PanelSongName,
} from "@/stats/panel-list.style";
import type { PanelRow } from "@/stats/panel-row";

/** A highlights popover's songs or episodes, each with its value. */
export function PanelList({ rows }: { rows: PanelRow[] }) {
  const listed = panelListView(rows);
  return (
    <PanelRows>
      {listed.map((row) => (
        <PanelRowItem key={row.key}>
          {row.song ? (
            <PanelSongName>
              <PanelSongLink href={row.href}>{row.text}</PanelSongLink>
              {row.byline && (
                <PanelByline>
                  {" · "}
                  {row.byline}
                </PanelByline>
              )}
            </PanelSongName>
          ) : (
            <PanelEpisodeLink href={row.href} hint={row.hint}>
              {row.text}
            </PanelEpisodeLink>
          )}
          {row.value && <PanelRowValue>{row.value}</PanelRowValue>}
        </PanelRowItem>
      ))}
    </PanelRows>
  );
}
