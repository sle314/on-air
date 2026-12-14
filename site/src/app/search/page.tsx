import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RankedList } from "@/components/ranked-list";
import { SectionHeading } from "@/components/section-heading";
import { searchArtists, searchSongs } from "@/db/queries/search";
import { nameKey } from "@/lib/fold";
import { MAX_QUERY } from "@/lib/search";
import { artistPath, songPath } from "@/lib/urls";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t("search.title"), robots: { index: false } };
}

interface Props {
  searchParams: Promise<{ q?: string | string[] }>;
}

export default async function SearchPage({ searchParams }: Props) {
  const t = await getTranslations();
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
        {query ? t("search.results", { query }) : t("search.title")}
      </h1>
      {!searchable ? (
        <p className="text-muted-foreground">{t("search.tooShort")}</p>
      ) : songs.length === 0 && artists.length === 0 ? (
        <p className="text-muted-foreground">{t("search.none")}</p>
      ) : (
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
          {songs.length > 0 && (
            <section>
              <SectionHeading>{t("search.songs")}</SectionHeading>
              <RankedList
                items={songs.map((song) => ({
                  key: song.trackId,
                  href: songPath(song.trackId, song.songKey),
                  title: song.title,
                  detail: song.artist,
                  count: t("units.plays", { count: song.airings }),
                }))}
              />
            </section>
          )}
          {artists.length > 0 && (
            <section>
              <SectionHeading>{t("search.artists")}</SectionHeading>
              <RankedList
                items={artists.map((artist) => ({
                  key: artist.id,
                  href: artistPath(artist.id, artist.nameKey),
                  title: artist.name,
                  count: t("units.plays", { count: artist.airings }),
                }))}
              />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
