import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Artwork } from "@/components/artwork";
import { listShows } from "@/db/queries/shows";
import { statsHref } from "@/lib/stats-query";
import { showPath } from "@/lib/urls";

export default async function Home() {
  const t = await getTranslations();
  const shows = await listShows();
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">{t("home.title")}</h1>
        {shows.length > 0 && (
          <Link href={statsHref({})} className="text-sm hover:underline">
            {t("stats.open")}
          </Link>
        )}
      </div>
      {shows.length === 0 ? (
        <p className="text-muted-foreground">{t("home.empty")}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
          {shows.map((show) => (
            <li key={show.id}>
              <Link href={showPath(show.slug)} className="group block space-y-2">
                <Artwork
                  src={show.imageUrl}
                  alt=""
                  sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
                  className="transition-opacity group-hover:opacity-90"
                />
                <div className="font-medium leading-tight">{show.name}</div>
                <div className="text-sm text-muted-foreground">
                  {t("show.progress", { analysed: show.analysed, listed: show.listed })}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
