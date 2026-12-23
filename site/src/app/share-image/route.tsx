import { ImageResponse } from "next/og";
import { getTranslations } from "next-intl/server";
import {
  ShareBars,
  ShareCard,
  ShareDescription,
  ShareText,
  ShareTitle,
} from "@/layout/share-image.style";

/** The site's own picture for shared links. A plain route rather than opengraph-image, which
 * would add it to every page beside the page's own cover. */
export async function GET() {
  const t = await getTranslations("site");
  return new ImageResponse(
    <ShareCard>
      <ShareBars />
      <ShareText>
        <ShareTitle>{t("name")}</ShareTitle>
        <ShareDescription>{t("description")}</ShareDescription>
      </ShareText>
    </ShareCard>,
    { width: 1200, height: 630 },
  );
}
