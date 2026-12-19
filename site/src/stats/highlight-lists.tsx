import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import {
  type Opened,
  rankedView,
  songEntriesView,
  songNameView,
} from "@/stats/highlight-lists.helpers";
import {
  EntryItem,
  EntryName,
  EntryValue,
  EpisodeLink,
  RankedFade,
  RankedList,
  RankedScrollBox,
  SongCredit,
  SongNameLine,
} from "@/stats/highlight-lists.style";
import { PanelDetails } from "@/stats/panel-details";
import type { SongStat } from "@/stats/queries";

/** A ranked list sized for about ten entries, scrolling through the rest; its foot fades,
 * since some systems hide scrollbars until one scrolls. */
export function Ranked({ children }: { children: ReactNode[] }) {
  const view = rankedView(children);
  return view.scrolls ? (
    <RankedScrollBox>
      <RankedList scrolls>{children}</RankedList>
      <RankedFade />
    </RankedScrollBox>
  ) : (
    <RankedList>{children}</RankedList>
  );
}

export function Entry({ name, value, opens }: { name: ReactNode; value: string; opens?: Opened }) {
  return (
    <EntryItem>
      <EntryName>{name}</EntryName>
      <EntryValue>
        {opens ? (
          <PanelDetails trigger={value} title={opens.title} subject={opens.subject} />
        ) : (
          value
        )}
      </EntryValue>
    </EntryItem>
  );
}

/** A ranked list of songs, each named with its artists, beside the value `value` gives. */
export function SongEntries<T extends { song: SongStat }>({
  found,
  value,
  opens,
}: {
  found: T[];
  value: (entry: T) => string;
  opens?: (song: SongStat) => Opened;
}) {
  const entries = songEntriesView(found, value, opens);
  return (
    <Ranked>
      {entries.map((entry) => (
        <Entry
          key={entry.key}
          name={<SongName song={entry.song} />}
          value={entry.value}
          opens={entry.opens}
        />
      ))}
    </Ranked>
  );
}

export function SongName({ song }: { song: SongStat }) {
  const view = songNameView(song);
  return (
    <SongNameLine>
      <Link href={view.href}>{view.title}</Link>
      <SongCredit>
        {" · "}
        {view.credits
          ? view.credits.map((credit) => (
              <Fragment key={credit.id}>
                {credit.afterAnother && ", "}
                <Link href={credit.href}>{credit.name}</Link>
              </Fragment>
            ))
          : view.artist}
      </SongCredit>
    </SongNameLine>
  );
}

/** The day an episode aired, linking to it; its title, which in one show's stats mostly
 * repeats the show's name, shows on hover. */
export function EpisodeName({ href, title, day }: { href: string; title: string; day: string }) {
  return (
    <EpisodeLink href={href} hint={title}>
      {day}
    </EpisodeLink>
  );
}
