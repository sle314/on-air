import { getTranslations } from "next-intl/server";
import { parseChildRequest } from "@/drill/child-request";
import { childrenOf } from "@/drill/children";

const notFound = () => new Response(null, { status: 404 });

/** What a list row holds when opened in place, e.g. an artist's songs. A GET, not a Server
 * Function, so several rows can load at once. */
export async function GET(request: Request, context: RouteContext<"/api/children/[kind]/[id]">) {
  const { kind, id } = await context.params;
  const parsed = parseChildRequest(kind, id, new URL(request.url).searchParams);
  if (!parsed) return notFound();
  const [t, tc] = await Promise.all([getTranslations(), getTranslations("countries")]);
  const children = await childrenOf(parsed, t, tc);
  if (!children) return notFound();
  // Short, so a load's refresh reaches the browser soon after the pages.
  return Response.json(children, { headers: { "Cache-Control": "public, max-age=60" } });
}
