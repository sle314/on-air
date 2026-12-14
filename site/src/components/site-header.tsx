import Link from "next/link";
import { SearchBox } from "@/components/search-box";
import { ThemeToggle } from "@/components/theme-toggle";
import { getMessages } from "@/i18n";

export function SiteHeader() {
  const messages = getMessages();
  return (
    <header className="border-b">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <Link
          href="/"
          className="mr-auto shrink-0 font-heading text-lg font-semibold tracking-tight"
        >
          {messages.site.name}
        </Link>
        <SearchBox
          label={messages.search.label}
          searching={messages.search.searching}
          className="order-last w-full sm:order-none sm:w-auto sm:min-w-64"
        />
        <ThemeToggle labels={messages.theme} />
      </div>
    </header>
  );
}
