import { ImageResponse } from "next/og";
import { getTranslations } from "next-intl/server";
import { PREVIEW_SIZE, type PreviewFacts, previewView } from "@/seo/preview.helpers";
import {
  PreviewArtwork,
  PreviewCard,
  PreviewFigure,
  PreviewFigures,
  PreviewFoot,
  PreviewHeading,
  PreviewKicker,
  PreviewLine,
  PreviewMark,
  PreviewText,
  PreviewTitle,
} from "@/seo/preview-image.style";

/** A page's link preview, for its opengraph-image route. */
export async function previewImage(facts: PreviewFacts) {
  const [t, view] = await Promise.all([getTranslations("site"), previewView(facts)]);
  return new ImageResponse(
    <PreviewCard>
      <PreviewText>
        <PreviewHeading>
          <PreviewKicker>{view.kicker}</PreviewKicker>
          <PreviewTitle long={view.long}>{view.title}</PreviewTitle>
          {view.line && <PreviewLine>{view.line}</PreviewLine>}
          <PreviewFigures>
            {view.figures.map((figure) => (
              <PreviewFigure key={figure}>{figure}</PreviewFigure>
            ))}
          </PreviewFigures>
        </PreviewHeading>
        <PreviewFoot>
          <PreviewMark />
          {t("name")}
        </PreviewFoot>
      </PreviewText>
      {view.artwork && <PreviewArtwork src={view.artwork} />}
    </PreviewCard>,
    PREVIEW_SIZE,
  );
}
