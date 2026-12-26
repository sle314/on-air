import { parseChildRequest } from "@/drill/child-request";
import { childrenOf } from "@/drill/children";
import { notFoundResponse, translatedJson } from "@/shared/json-route";

/** What a list row holds when opened in place, e.g. an artist's songs. A GET, not a Server
 * Function, so several rows can load at once. */
export async function GET(request: Request, context: RouteContext<"/api/children/[kind]/[id]">) {
  const { kind, id } = await context.params;
  const parsed = parseChildRequest(kind, id, new URL(request.url).searchParams);
  if (!parsed) return notFoundResponse();
  return translatedJson((t, tc) => childrenOf(parsed, t, tc));
}
