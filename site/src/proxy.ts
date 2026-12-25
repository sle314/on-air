import { type NextRequest, NextResponse } from "next/server";
import { episodeAirDate } from "@/episode/episode-address";
import { episodeAddressRedirect } from "@/episode/episode-page.helpers";
import { EPISODES_PATH } from "@/shared/urls";

const EPISODES = `${EPISODES_PATH}/`;

/** Sends an episode asked for under another address to its own with a real 308: the page can
 * only redirect in the browser, as it streams its loading state first. */
export async function proxy(request: NextRequest) {
  const ref = request.nextUrl.pathname.slice(EPISODES.length);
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
