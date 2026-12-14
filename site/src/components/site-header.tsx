import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { getMessages } from "@/i18n";

export function SiteHeader() {
  const messages = getMessages();
  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
        <Link href="/" className="font-heading text-lg font-semibold tracking-tight">
          {messages.site.name}
        </Link>
        <ThemeToggle labels={messages.theme} />
      </div>
    </header>
  );
}
