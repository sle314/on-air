import { getTranslations } from "next-intl/server";
import { parsePanelRequest } from "@/stats/panel-request";
import { panelRows } from "@/stats/panels";

const notFound = () => new Response(null, { status: 404 });

/** What a highlights popover lists, loaded when it opens rather than sent with the page. */
export async function GET(request: Request, context: RouteContext<"/api/highlights/[panel]">) {
  const { panel } = await context.params;
  const parsed = parsePanelRequest(panel, new URL(request.url).searchParams);
  if (!parsed) return notFound();
  const [t, tc] = await Promise.all([getTranslations(), getTranslations("countries")]);
  const rows = await panelRows(parsed, t, tc);
  if (!rows) return notFound();
  // Short, so a load's refresh reaches the browser soon after the pages.
  return Response.json(rows, { headers: { "Cache-Control": "public, max-age=60" } });
}
