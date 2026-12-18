import { type NextRequest, NextResponse } from "next/server";
import { episodeAirDate } from "@/episode/episode-address";
import { episodeAddressRedirect } from "@/episode/episode-page.helpers";

const EPISODES = "/episodes/";

/** Sends an episode asked for under another address to its own with a real 308: the page can
 * only redirect in the browser, as it streams its loading state first. One small query per
 * episode request, as the proxy runs before any cache. */
export async function proxy(request: NextRequest) {
  const ref = request.nextUrl.pathname.slice(EPISODES.length);
  const to = await episodeAddressRedirect(ref, episodeAirDate);
  return to ? NextResponse.redirect(new URL(to, request.url), 308) : NextResponse.next();
}

export const config = { matcher: "/episodes/:ref" };
