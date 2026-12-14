"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useTransition } from "react";
import { Spinner } from "@/components/spinner";
import { Input } from "@/components/ui/input";
import { MAX_QUERY } from "@/lib/search";

export function SearchBox({
  label,
  searching,
  className,
}: {
  label: string;
  searching: string;
  className?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = new FormData(event.currentTarget).get("q")?.toString() ?? "";
    startTransition(() => router.push(`/search?q=${encodeURIComponent(query)}`));
  }

  return (
    <search className={className}>
      <form action="/search" onSubmit={search} className="relative flex items-center">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-2.5 size-4 text-muted-foreground"
        />
        <Input
          type="search"
          name="q"
          maxLength={MAX_QUERY}
          aria-label={label}
          placeholder={label}
          className="pr-8 pl-8"
        />
        <span className="absolute right-2.5">
          <Spinner active={pending} label={searching} className="text-muted-foreground" />
        </span>
      </form>
    </search>
  );
}
