import { metadataBase } from "@/shared/canonical";
import { imageUrl } from "@/shared/urls";

/** What a page's link preview shows: a line naming the kind of page, its title, a line under
 * it, a few figures, and the page's artwork when it has any. */
export interface PreviewFacts {
  kicker: string;
  title: string;
  line?: string | null;
  figures: string[];
  image?: string | null;
}

export const PREVIEW_SIZE = { width: 1200, height: 630 };

/** Titles longer than this are drawn smaller, so most fit on two lines: the text has less
 * room beside artwork. */
const LONG_TITLE = 32;
const LONG_TITLE_BESIDE_ARTWORK = 20;
const ARTWORK_TYPES = new Set(["image/jpeg", "image/png"]);
const ARTWORK_MAX_BYTES = 4_000_000;
const ARTWORK_WAIT_MS = 3_000;

/** The artwork as a data address the drawing can embed. Null when it can't be had in time or
 * isn't a JPEG or PNG (all the drawing reads): a preview without art beats none. Only a site
 * that knows its public address is ever previewed, so test and local builds fetch nothing. */
export async function artworkData(url: string | null | undefined): Promise<string | null> {
  const shown = imageUrl(url ?? null);
  if (!shown || !metadataBase) return null;
  try {
    const response = await fetch(shown, { signal: AbortSignal.timeout(ARTWORK_WAIT_MS) });
    const type = response.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
    if (!response.ok || !ARTWORK_TYPES.has(type)) return null;
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength > ARTWORK_MAX_BYTES) return null;
    return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
  } catch {
    return null;
  }
}

export async function previewView(facts: PreviewFacts) {
  const artwork = await artworkData(facts.image);
  return {
    ...facts,
    line: facts.line ?? null,
    long: facts.title.length > (artwork ? LONG_TITLE_BESIDE_ARTWORK : LONG_TITLE),
    artwork,
  };
}
