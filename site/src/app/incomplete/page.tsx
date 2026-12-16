import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DrillList } from "@/components/drill-list";
import { incompleteEpisodes } from "@/db/queries/episodes";
import { clock } from "@/i18n/format";
import { episodeRow, joined } from "@/lib/rows";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("incomplete");
  return { title: t("title") };
}

export default async function IncompletePage() {
  const t = await getTranslations();
  const episodes = await incompleteEpisodes();
  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          {t("incomplete.title")}
        </h1>
        <p className="max-w-prose text-muted-foreground">{t("incomplete.intro")}</p>
      </div>
      {episodes.length === 0 ? (
        <p className="text-muted-foreground">{t("incomplete.empty")}</p>
      ) : (
        <DrillList
          numbered={false}
          rows={episodes.map((episode) => {
            const row = episodeRow(episode, t);
            const unchecked =
              episode.failedAt.length > 0
                ? t("incomplete.uncheckedAt", { times: episode.failedAt.map(clock).join(", ") })
                : t("incomplete.uncheckedCount", { count: episode.failed });
            return { ...row, detail: joined(row.detail, unchecked) };
          })}
        />
      )}
    </section>
  );
}
