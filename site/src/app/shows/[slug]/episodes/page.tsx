import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { EpisodeGrid } from "@/components/episode-grid";
import { latestEpisodes } from "@/db/queries/episodes";
import { getShow, showParams } from "@/db/queries/shows";
import { decoded, showPath } from "@/lib/urls";

interface Props {
  params: Promise<{ slug: string }>;
}

export const generateStaticParams = showParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const show = await getShow(decoded((await params).slug));
  return { title: show ? t("episodes.title", { show: show.name }) : t("notFound.title") };
}

export default async function ShowEpisodesPage({ params }: Props) {
  const show = await getShow(decoded((await params).slug));
  if (!show) notFound();
  const t = await getTranslations();
  const episodes = await latestEpisodes(show.id, null);
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <Link href={showPath(show.slug)} className="text-sm text-muted-foreground hover:underline">
          {show.name}
        </Link>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          {t("units.episodes", { count: episodes.length })}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("show.progress", { analysed: show.analysed, listed: show.listed })}
        </p>
      </header>
      {episodes.length === 0 ? (
        <p className="text-muted-foreground">{t("episodes.empty")}</p>
      ) : (
        <EpisodeGrid episodes={episodes} />
      )}
    </div>
  );
}
