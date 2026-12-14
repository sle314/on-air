import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EpisodeGrid } from "@/components/episode-grid";
import { latestEpisodes } from "@/db/queries/episodes";
import { getShow, showParams } from "@/db/queries/shows";
import { getMessages } from "@/i18n";
import { decoded, showPath } from "@/lib/urls";

interface Props {
  params: Promise<{ slug: string }>;
}

export const generateStaticParams = showParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const show = await getShow(decoded((await params).slug));
  return { title: show ? getMessages().episodes.title(show.name) : getMessages().notFound.title };
}

export default async function ShowEpisodesPage({ params }: Props) {
  const show = await getShow(decoded((await params).slug));
  if (!show) notFound();
  const messages = getMessages();
  const episodes = await latestEpisodes(show.id, null);
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <Link href={showPath(show.slug)} className="text-sm text-muted-foreground hover:underline">
          {show.name}
        </Link>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          {messages.units.episodes(episodes.length)}
        </h1>
        <p className="text-sm text-muted-foreground">
          {messages.show.progress(show.analysed, show.listed)}
        </p>
      </header>
      {episodes.length === 0 ? (
        <p className="text-muted-foreground">{messages.episodes.empty}</p>
      ) : (
        <EpisodeGrid episodes={episodes} />
      )}
    </div>
  );
}
