import { parseBandPanelRequest } from "@/live/band-panel-request";
import { bandPanelRows } from "@/live/band-panels";
import { loadBandStats } from "@/live/band-stats-data";
import { liveSeriesOf } from "@/live/queries";
import { notFoundResponse, translatedJson } from "@/shared/json-route";
import { searchParamsOf } from "@/shared/urls";

/** What a band highlights popover lists, loaded when it opens rather than sent with the page. */
export async function GET(request: Request, context: RouteContext<"/api/band-highlights/[panel]">) {
  const { panel } = await context.params;
  const search = new URL(request.url).searchParams;
  const parsed = parseBandPanelRequest(panel, search);
  if (!parsed) return notFoundResponse();
  return translatedJson(async () => {
    const band = await liveSeriesOf(parsed.band);
    if (!band) return null;
    const { kept } = await loadBandStats(band, searchParamsOf(search));
    return bandPanelRows(band, parsed.subject, kept);
  });
}
