import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { showParams } from "@/routes/params";
import { canonical } from "@/shared/canonical";
import { showSectionPath } from "@/shared/urls";
import { showFromParams } from "@/show/from-params";
import { ShowHighlights } from "@/show/show-highlights";
import { StatsLoading } from "@/stats/stats-frame";

interface Props {
  params: Promise<{ slug: string }>;
}

export const generateStaticParams = showParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const show = await showFromParams(params);
  if (!show) return { title: t("notFound.title") };
  return {
    title: t("show.highlightsTitle", { show: show.name }),
    alternates: canonical(showSectionPath(show.slug, "highlights")),
  };
}

export default async function ShowHighlightsPage({ params }: Props) {
  const show = await showFromParams(params);
  if (!show) notFound();
  return (
    <Suspense fallback={<StatsLoading />}>
      <ShowHighlights show={show} />
    </Suspense>
  );
}
