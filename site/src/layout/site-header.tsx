import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SiteNav } from "@/layout/site-nav";
import { ThemeToggle } from "@/layout/theme-toggle";
import { SearchBox } from "@/search/search-box";

export async function SiteHeader() {
  const t = await getTranslations();
  return (
    <header className="border-b">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <Link
          href="/"
          className="mr-auto shrink-0 font-heading text-lg font-semibold tracking-tight"
        >
          {t("site.name")}
        </Link>
        <SiteNav
          label={t("nav.label")}
          labels={{
            shows: t("nav.shows"),
            stats: t("nav.stats"),
            incomplete: t("nav.incomplete"),
          }}
        />
        <SearchBox
          label={t("search.label")}
          searching={t("search.searching")}
          className="order-last w-full sm:order-none sm:w-auto sm:min-w-64"
        />
        <ThemeToggle
          labels={{
            toggle: t("theme.toggle"),
            system: t("theme.system"),
            light: t("theme.light"),
            dark: t("theme.dark"),
          }}
        />
      </div>
    </header>
  );
}
