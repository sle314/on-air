import type { Metadata } from "next";
import { RankedList } from "@/components/ranked-list";
import { SectionHeading } from "@/components/section-heading";
import { searchArtists, searchSongs } from "@/db/queries/search";
import { getMessages } from "@/i18n";
import { nameKey } from "@/lib/fold";
import { MAX_QUERY } from "@/lib/search";
import { artistPath, songPath } from "@/lib/urls";

export const metadata: Metadata = {
  title: getMessages().search.title,
  robots: { index: false },
};

interface Props {
  searchParams: Promise<{ q?: string | string[] }>;
}

export default async function SearchPage({ searchParams }: Props) {
  const messages = getMessages();
  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q)?.trim().slice(0, MAX_QUERY) ?? "";
  const key = nameKey(query);
  const searchable = [...key].length >= 2;
  const [songs, artists] = searchable
    ? await Promise.all([searchSongs(key), searchArtists(key)])
    : [[], []];
  return (
    <div className="space-y-8">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">
        {query ? messages.search.results(query) : messages.search.title}
      </h1>
      {!searchable ? (
        <p className="text-muted-foreground">{messages.search.tooShort}</p>
      ) : songs.length === 0 && artists.length === 0 ? (
        <p className="text-muted-foreground">{messages.search.none}</p>
      ) : (
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
          {songs.length > 0 && (
            <section>
              <SectionHeading>{messages.search.songs}</SectionHeading>
              <RankedList
                items={songs.map((song) => ({
                  key: song.trackId,
                  href: songPath(song.trackId, song.songKey),
                  title: song.title,
                  detail: song.artist,
                  count: messages.units.plays(song.airings),
                }))}
              />
            </section>
          )}
          {artists.length > 0 && (
            <section>
              <SectionHeading>{messages.search.artists}</SectionHeading>
              <RankedList
                items={artists.map((artist) => ({
                  key: artist.id,
                  href: artistPath(artist.id, artist.nameKey),
                  title: artist.name,
                  count: messages.units.plays(artist.airings),
                }))}
              />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
