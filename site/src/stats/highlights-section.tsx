import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { DecadesCard, EvergreensCard } from "@/stats/highlight-cards";
import { Shares } from "@/stats/highlight-charts";
import { Card, Glance } from "@/stats/highlight-layout";
import { Entry, Ranked, SongEntries, SongName } from "@/stats/highlight-lists";
import { highlightsView } from "@/stats/highlights-section.helpers";
import {
  HighlightCards,
  HighlightsBox,
  PairedSongs,
  TypicalYear,
} from "@/stats/highlights-section.style";
import type { ArtistStat, SongPair, SongStat } from "@/stats/queries";

export async function Highlights({
  songs,
  artists,
  together,
  episodes,
}: {
  songs: SongStat[];
  artists: ArtistStat[];
  together: SongPair[];
  episodes: number;
}) {
  const [t, tf, tu, tc] = await Promise.all([
    getTranslations("highlights"),
    getTranslations("highlights.figure"),
    getTranslations("units"),
    getTranslations("countries"),
  ]);
  const view = highlightsView({ songs, artists, together, episodes, t, tf, tu, tc });
  return (
    <HighlightsBox label={t("label")}>
      <Glance
        title={t("glance")}
        beside={
          view.decades && (
            <DecadesCard found={view.decades} t={t}>
              {view.typicalYear && <TypicalYear>{view.typicalYear}</TypicalYear>}
            </DecadesCard>
          )
        }
        figures={view.figures}
      />
      <HighlightCards>
        {view.favourites && (
          <Card title={t("favourites")} note={t("favouritesNote")}>
            <Ranked>
              {view.favourites.map((artist) => (
                <Entry
                  key={artist.id}
                  name={<Link href={artist.href}>{artist.name}</Link>}
                  value={artist.value}
                  opens={artist.opens}
                />
              ))}
            </Ranked>
          </Card>
        )}
        {view.catalogues && (
          <Card title={t("catalogues")} note={t("cataloguesNote")}>
            <Ranked>
              {view.catalogues.map((artist) => (
                <Entry
                  key={artist.id}
                  name={<Link href={artist.href}>{artist.name}</Link>}
                  value={artist.value}
                  opens={artist.opens}
                />
              ))}
            </Ranked>
          </Card>
        )}
        {view.oldest && (
          <Card title={t("oldest")} note={t("oldestNote")}>
            <SongEntries found={view.oldest} value={view.oldestYear} />
          </Card>
        )}
        {view.evergreens && (
          <EvergreensCard songs={view.evergreens} plays={view.playCount} dated t={t} />
        )}
        {view.pairs && (
          <Card title={t("together")} note={t("togetherNote")}>
            <Ranked>
              {view.pairs.map((pair) => (
                <Entry
                  key={pair.key}
                  name={
                    <PairedSongs>
                      <SongName song={pair.first} />
                      <SongName song={pair.second} />
                    </PairedSongs>
                  }
                  value={pair.value}
                  opens={pair.opens}
                />
              ))}
            </Ranked>
          </Card>
        )}
      </HighlightCards>
      <HighlightCards>
        {view.countries && (
          <Card title={t("countries")} note={t("countriesNote")}>
            <Shares shares={view.countries} t={t} />
          </Card>
        )}
        {view.genres && (
          <Card title={t("genres")}>
            <Shares shares={view.genres} t={t} />
          </Card>
        )}
        {view.labels && (
          <Card title={t("labels")}>
            <Shares shares={view.labels} t={t} />
          </Card>
        )}
      </HighlightCards>
    </HighlightsBox>
  );
}
