import { artistFavorite } from "@/favorites/favorites.helpers";
import type { Translate } from "@/i18n/index";
import { joined } from "@/list/rows";
import { BAND_PAGE_PARAM, BAND_SIZE_PARAM } from "@/live/live-index-page.helpers";
import type { LiveSeries } from "@/live/queries";
import {
  artistPath,
  firstParam,
  LIVE_PATH,
  queryOf,
  type SearchParams,
  withQuery,
} from "@/shared/urls";

/** Tiles fill rows of two, three and four, so each size is a multiple of all of them. */
export const BAND_PAGE_SIZES = [24, 48, 96] as const;

export type BandTileText = Translate<"units.concerts" | "liveIndex.years">;

export type LiveBandsText = BandTileText &
  Translate<"liveIndex.bandsPerPage" | "liveIndex.bandPages" | "liveIndex.bandPagesAfter">;

/** A band as a small tile: its photo, name, concerts and the years they span. */
export function bandTile(band: LiveSeries, t: BandTileText) {
  const [first, last] = [band.firstDate?.slice(0, 4), band.lastDate?.slice(0, 4)];
  return {
    key: `band-${band.id}`,
    href: artistPath(band.artistSlug),
    name: band.name,
    facts: joined(
      t("units.concerts", { count: band.concerts }),
      first && last && first !== last ? t("liveIndex.years", { first, last }) : first,
    ),
    image: band.imageUrl,
    logo: band.imageLogo,
    favorite: artistFavorite({ slug: band.artistSlug, name: band.name }),
  };
}

export type BandTile = ReturnType<typeof bandTile>;

/** One page of the bands as tiles, in the order given, with links to the others and to another page
 * size that keep the rest of the address, the concert table's state included. */
export function liveBandsView(bands: LiveSeries[], raw: SearchParams, t: LiveBandsText) {
  const asked = firstParam(raw, BAND_PAGE_PARAM);
  const size =
    BAND_PAGE_SIZES.find((known) => String(known) === firstParam(raw, BAND_SIZE_PARAM)) ??
    BAND_PAGE_SIZES[0];
  const pages = Math.max(1, Math.ceil(bands.length / size));
  const page = Math.min(asked && /^[1-9]\d{0,5}$/.test(asked) ? Number(asked) : 1, pages);
  const href = (change: { page: number; size: number }) => {
    const query = queryOf(raw);
    query.delete(BAND_PAGE_PARAM);
    query.delete(BAND_SIZE_PARAM);
    if (change.page > 1) query.set(BAND_PAGE_PARAM, String(change.page));
    if (change.size !== BAND_PAGE_SIZES[0]) query.set(BAND_SIZE_PARAM, String(change.size));
    return withQuery(LIVE_PATH, query);
  };
  const first = (page - 1) * size;
  return {
    tiles: bands.slice(first, first + size).map((band) => bandTile(band, t)),
    pages: {
      page,
      pages,
      hrefFor: (to: number) => href({ page: to, size }),
      label: t("liveIndex.bandPages"),
      labelAfter: t("liveIndex.bandPagesAfter"),
    },
    sizes:
      bands.length > BAND_PAGE_SIZES[0]
        ? {
            label: t("liveIndex.bandsPerPage"),
            current: String(size),
            choices: BAND_PAGE_SIZES.map((choice) => ({
              value: String(choice),
              text: String(choice),
              href: href({ page: 1, size: choice }),
            })),
          }
        : null,
  };
}
