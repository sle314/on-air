import type { BandList } from "@/live/band-highlights.helpers";
import { EntryDetail, EntryLink } from "@/live/band-list-card.style";
import { Card } from "@/stats/highlight-layout";
import { Entry, Ranked } from "@/stats/highlight-lists";

/** A ranked list of a band's songs, concerts or places, each linking where it has a page. */
export function BandListCard({ list }: { list: BandList }) {
  return (
    <Card title={list.title} note={list.note}>
      <Ranked>
        {list.entries.map((entry) => (
          <Entry
            key={entry.key}
            name={
              <>
                {entry.href ? <EntryLink href={entry.href}>{entry.name}</EntryLink> : entry.name}
                {entry.detail && <EntryDetail>{entry.detail}</EntryDetail>}
              </>
            }
            value={entry.value}
            opens={entry.opens}
          />
        ))}
      </Ranked>
    </Card>
  );
}
