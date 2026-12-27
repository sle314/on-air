import { type NextRequest, NextResponse } from "next/server";
import { episodeAirDate } from "@/episode/episode-address";
import { episodeAddressRedirect } from "@/episode/episode-page.helpers";
import { EPISODES_PATH } from "@/shared/urls";
import { statsRedirect } from "@/stats/stats-redirect";

const EPISODES = `${EPISODES_PATH}/`;

/** Sends an episode asked for under another address to its own, and an old stats address to
 * the show's or band's tab, with a real 308: the pages can only redirect in the browser, as they
 * stream their loading state first. */
export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  if (!pathname.startsWith(EPISODES)) {
    const to = statsRedirect(pathname, searchParams);
    return to ? NextResponse.redirect(new URL(to, request.url), 308) : NextResponse.next();
  }
  const ref = pathname.slice(EPISODES.length);
  try {
    const to = await episodeAddressRedirect(ref, episodeAirDate);
    if (to) return NextResponse.redirect(new URL(to, request.url), 308);
  } catch (error) {
    // The page redirects in the browser too, so a failed lookup only costs the status code.
    console.warn("episode_address_lookup_failed", {
      ref,
      message: error instanceof Error ? error.message : String(error),
    });
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/stats",
    "/stats/played",
    "/stats/live",
    "/stats/live/played",
    {
      source: "/episodes/:ref",
      // The app's own links and prefetches already use each episode's own address.
      missing: [
        { type: "header", key: "rsc" },
        { type: "header", key: "next-router-prefetch" },
      ],
    },
  ],
};
