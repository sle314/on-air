import type { ArtistHub } from "@/artist/artist-hub";
import { photoCredit } from "@/artist/artist-photo.helpers";
import type { Artist } from "@/artist/queries";
import { type FormerText, localCountryName } from "@/countries/names";
import { artistFavorite } from "@/favorites/favorites.helpers";
import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { joined } from "@/list/rows";
import { type LiveText, liveFacts } from "@/live/live-page.helpers";
import type { TabLink } from "@/shared/tab-links";
import { artistHighlightsPath, artistPath, artistRadioPath, artistSongsPath } from "@/shared/urls";
import { statsHref } from "@/stats/stats-query";

export type ArtistTab = "concerts" | "songs" | "highlights" | "radio";

export type ArtistHeaderText = LiveText &
  Translate<
    | "units.plays"
    | "units.episodes"
    | "artist.playedOn"
    | "artist.playedFrom"
    | "artist.onRadio"
    | "artist.live"
    | "artist.tabs.concerts"
    | "artist.tabs.songs"
    | "artist.tabs.highlights"
    | "artist.tabs.radio"
  >;

/** "3 plays · 2 songs · 1 episode · played from … to …" */
export function radioFacts(artist: Artist, t: ArtistHeaderText): string | undefined {
  const first = airDate(artist.firstAired);
  const last = airDate(artist.lastAired);
  return joined(
    t("units.plays", { count: artist.plays }),
    t("units.songs", { count: artist.songs }),
    t("units.episodes", { count: artist.episodes }),
    first === last
      ? t("artist.playedOn", { date: first })
      : t("artist.playedFrom", { first, last }),
  );
}

/** The header of an artist's pages: what the radio played and their concerts, each on a line
 * of its own and named only when there are both. A band has tabs: its concerts, the songs it
 * played and, when the radio played it too, the radio's. */
export function artistHeaderView(
  hub: ArtistHub,
  tab: ArtistTab | null,
  t: ArtistHeaderText,
  tc: FormerText,
) {
  const { radio, live } = hub;
  const both = radio !== undefined && live !== undefined;
  const radioLine = radio && radioFacts(radio, t);
  const liveLine = live && liveFacts(live, t);
  return {
    name: hub.name,
    favorite: artistFavorite(hub),
    photo: radio?.photo ?? null,
    credit: radio?.photo ? photoCredit(radio.photo) : null,
    songCover: radio?.photo ? null : (radio?.songCover ?? null),
    countries:
      radio && radio.countries.length > 0
        ? radio.countries.map((code) => localCountryName(code, tc)).join(" · ")
        : null,
    radioFacts: radioLine && both ? t("artist.onRadio", { facts: radioLine }) : (radioLine ?? null),
    liveFacts: liveLine && both ? t("artist.live", { facts: liveLine }) : (liveLine ?? null),
    highlightsHref: radio?.mainShow
      ? statsHref({ show: radio.mainShow, artist: radio.name, artistId: radio.id }, "highlights")
      : null,
    tabs: live
      ? ([
          {
            href: artistPath(hub.slug),
            text: t("artist.tabs.concerts"),
            current: tab === "concerts",
          },
          {
            href: artistSongsPath(hub.slug),
            text: t("artist.tabs.songs"),
            current: tab === "songs",
          },
          {
            href: artistHighlightsPath(hub.slug),
            text: t("artist.tabs.highlights"),
            current: tab === "highlights",
          },
          ...(radio
            ? [
                {
                  href: artistRadioPath(hub.slug),
                  text: t("artist.tabs.radio"),
                  current: tab === "radio",
                },
              ]
            : []),
        ] satisfies TabLink[])
      : null,
  };
}
