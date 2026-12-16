import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Artwork } from "@/artwork/artwork";
import { SkeletonGrid } from "@/loading/skeleton-grid";
import { decoded, showPath, showSectionPath } from "@/shared/urls";
import { getShow } from "@/show/queries";
import { ShowTabs } from "@/show/show-tabs";

/** A show's name, artwork and progress, with tabs for its sections. */
export async function ShowHeader({ params }: { params: Promise<{ slug: string }> }) {
  const show = await getShow(decoded((await params).slug));
  if (!show) notFound();
  const t = await getTranslations();
  return (
    <>
      <header className="flex flex-col gap-6 sm:flex-row sm:items-end">
        <Artwork src={show.imageUrl} alt="" sizes="160px" className="w-40 shrink-0" header />
        <div className="space-y-2">
          <h1 className="font-heading text-3xl font-semibold tracking-tight">{show.name}</h1>
          {show.description && (
            <p className="max-w-prose text-muted-foreground">{show.description}</p>
          )}
          <p className="text-sm text-muted-foreground">
            {t("show.progress", { analysed: show.analysed, listed: show.listed })}
            {show.incomplete > 0 && ` · ${t("show.incomplete", { count: show.incomplete })}`}
          </p>
        </div>
      </header>
      <ShowTabs
        label={t("tabs.label")}
        tabs={[
          { segment: null, href: showPath(show.slug), text: t("tabs.overview") },
          ...(["songs", "artists", "episodes"] as const).map((section) => ({
            segment: section,
            href: showSectionPath(show.slug, section),
            text: t(`tabs.${section}`),
          })),
        ]}
      />
    </>
  );
}

/** Purely visual: the section below it says the page is loading. */
export function ShowHeaderLoading() {
  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
        <SkeletonGrid className="w-40 shrink-0" />
        <SkeletonGrid rows={2} variant="line" className="w-64" />
      </div>
      <div className="border-b">
        <div className="-mb-px border-b-2 border-transparent py-2">
          <SkeletonGrid variant="line" className="w-72" />
        </div>
      </div>
    </div>
  );
}
