import "server-only";
import { getTranslations } from "next-intl/server";

export const notFoundResponse = () => new Response(null, { status: 404 });

const loadTexts = () => Promise.all([getTranslations(), getTranslations("countries")]);

/** A route's JSON answer, worked out with the interface and country texts; 404 when there is
 * none. */
export async function translatedJson<T>(
  answer: (...texts: Awaited<ReturnType<typeof loadTexts>>) => Promise<T | null>,
): Promise<Response> {
  const value = await answer(...(await loadTexts()));
  if (value === null) return notFoundResponse();
  // Short, so a load's refresh reaches the browser soon after the pages.
  return Response.json(value, { headers: { "Cache-Control": "public, max-age=60" } });
}
