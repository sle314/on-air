import { getTranslations } from "next-intl/server";
import { artistsWithPage } from "@/artist/queries";
import { bandSongPageView, bandSwitch, chosenPerformance } from "@/live/band-song-page.helpers";
import { ConcertTable } from "@/live/concert-table";
import { bandSong, concertsPlaying, type LivePerformance, liveSeriesOf } from "@/live/queries";
import { SectionHeading } from "@/shared/section-heading";
import { SwitchLinks } from "@/shared/switch-links";
import type { SearchParams } from "@/shared/urls";
import {
  SongBandLink,
  SongLine,
  SongLiveFacts,
  SongLiveSection,
  WriterLink,
} from "@/song/song-live.style";

/** How the bands played a song live: one band at a time, picked in the address, with how often
 * and where in a concert it was played and the concerts themselves. */
export async function SongLive({
  performances,
  searchParams,
}: {
  performances: LivePerformance[];
  searchParams: Promise<SearchParams>;
}) {
  const chosen = chosenPerformance(await searchParams, performances);
  if (!chosen) return null;
  const [t, tc, artists, band] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    artistsWithPage(),
    liveSeriesOf(chosen.artistSlug),
  ]);
  const song = band && (await bandSong(band.id, chosen.songSlug));
  if (!band || !song) return null;
  const view = bandSongPageView({ band, song, pages: { artists }, t, tc });
  const switched = bandSwitch(performances, chosen, t);
  return (
    <SongLiveSection>
      <SectionHeading>{t("live.playedLive")}</SectionHeading>
      {switched && <SwitchLinks label={switched.label} choices={switched.choices} />}
      <SongLiveFacts>
        <SongBandLink href={view.band.href}>{view.band.name}</SongBandLink>
        {view.writtenBy && (
          <SongLine>
            <span>{view.writtenBy}</span>
            {view.writers.map((writer) => (
              <WriterLink key={writer.href} href={writer.href}>
                {writer.name}
              </WriterLink>
            ))}
            {view.writerName && <span>{view.writerName}</span>}
          </SongLine>
        )}
        <SongLine>{view.facts}</SongLine>
        {view.roles && <SongLine>{view.roles}</SongLine>}
      </SongLiveFacts>
      <section>
        <SectionHeading>{t("bandSong.concerts")}</SectionHeading>
        <ConcertTable
          searchParams={searchParams}
          rows={() => concertsPlaying(song.trackId, view.scope)}
          view={view}
        />
      </section>
    </SongLiveSection>
  );
}
