import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DrillList } from "@/components/drill-list";
import { SectionHeading } from "@/components/section-heading";
import { type Matches, searchArtists, searchSongs } from "@/db/queries/search";
import { nameKey } from "@/lib/fold";
import { artistRow, songRow } from "@/lib/rows";
import { MAX_QUERY } from "@/lib/search";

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
    : [NO_MATCHES, NO_MATCHES];
  return (
    <div className="space-y-8">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">
        {query ? t("search.results", { query }) : t("search.title")}
      </h1>
      {!searchable ? (
        <p className="text-muted-foreground">{t("search.tooShort")}</p>
      ) : songs.total === 0 && artists.total === 0 ? (
        <p className="text-muted-foreground">{t("search.none")}</p>
      ) : (
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
          {songs.total > 0 && (
            <section>
              <SectionHeading>{t("search.songs")}</SectionHeading>
              <Shown count={songs.rows.length} total={songs.total} />
              <DrillList rows={songs.rows.map((song) => songRow(song, t))} />
            </section>
          )}
          {artists.total > 0 && (
            <section>
              <SectionHeading>{t("search.artists")}</SectionHeading>
              <Shown count={artists.rows.length} total={artists.total} />
              <DrillList rows={artists.rows.map((artist) => artistRow(artist, t))} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}

const NO_MATCHES: Matches<never> = { rows: [], total: 0 };

/** Says when a list shows only the first of its matches. */
async function Shown({ count, total }: { count: number; total: number }) {
  if (count === total) return null;
  const t = await getTranslations("search");
  return <p className="mb-2 text-sm text-muted-foreground">{t("shown", { count, total })}</p>;
}
