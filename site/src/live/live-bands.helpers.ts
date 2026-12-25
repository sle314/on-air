import type { Translate } from "@/i18n/index";
import { PAGE_SIZES, type PageSize } from "@/list/table";
import { BAND_PAGE_PARAM, BAND_SIZE_PARAM, bandRow } from "@/live/live-index-page.helpers";
import type { LiveText } from "@/live/live-page.helpers";
import type { LiveSeries } from "@/live/queries";
import { firstParam, LIVE_PATH, type SearchParams, withQuery } from "@/shared/urls";

export type LiveBandsText = LiveText &
  Translate<"liveIndex.bandsPerPage" | "liveIndex.bandPages" | "liveIndex.bandPagesAfter">;

/** One page of the bands, in the order given, with links to the others and to another page
 * size that keep the rest of the address, the concert table's state included. */
export function liveBandsView(bands: LiveSeries[], raw: SearchParams, t: LiveBandsText) {
  const asked = firstParam(raw, BAND_PAGE_PARAM);
  const size =
    PAGE_SIZES.find((known) => String(known) === firstParam(raw, BAND_SIZE_PARAM)) ?? PAGE_SIZES[0];
  const pages = Math.max(1, Math.ceil(bands.length / size));
  const page = Math.min(asked && /^[1-9]\d{0,5}$/.test(asked) ? Number(asked) : 1, pages);
  const href = (change: { page: number; size: PageSize }) => {
    const query = queryOf(raw);
    query.delete(BAND_PAGE_PARAM);
    query.delete(BAND_SIZE_PARAM);
    if (change.page > 1) query.set(BAND_PAGE_PARAM, String(change.page));
    if (change.size !== PAGE_SIZES[0]) query.set(BAND_SIZE_PARAM, String(change.size));
    return withQuery(LIVE_PATH, query);
  };
  const first = (page - 1) * size;
  return {
    rows: bands.slice(first, first + size).map((band) => bandRow(band, t)),
    pages: {
      page,
      pages,
      hrefFor: (to: number) => href({ page: to, size }),
      label: t("liveIndex.bandPages"),
      labelAfter: t("liveIndex.bandPagesAfter"),
    },
    sizes:
      bands.length > PAGE_SIZES[0]
        ? {
            label: t("liveIndex.bandsPerPage"),
            current: String(size),
            choices: PAGE_SIZES.map((choice) => ({
              value: String(choice),
              text: String(choice),
              href: href({ page: 1, size: choice }),
            })),
          }
        : null,
  };
}

/** The address's query as the page was given it. */
function queryOf(raw: SearchParams): URLSearchParams {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(raw)) {
    for (const one of [value ?? []].flat()) query.append(name, one);
  }
  return query;
}
