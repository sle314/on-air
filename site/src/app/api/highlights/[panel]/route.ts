import { notFoundResponse, translatedJson } from "@/shared/json-route";
import { parsePanelRequest } from "@/stats/panel-request";
import { panelRows } from "@/stats/panels";

/** What a highlights popover lists, loaded when it opens rather than sent with the page. */
export async function GET(request: Request, context: RouteContext<"/api/highlights/[panel]">) {
  const { panel } = await context.params;
  const parsed = parsePanelRequest(panel, new URL(request.url).searchParams);
  if (!parsed) return notFoundResponse();
  return translatedJson((t, tc) => panelRows(parsed, t, tc));
}
