"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { nameKey } from "@/search/fold";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

/** A field naming the artist or song whose highlights to show: picking one of the offered
 * names opens it straight away, and clearing goes back to every artist and song. */
export function FocusPicker({
  focus,
  options,
  href,
  text,
}: {
  focus: string | null;
  options: string[];
  /** The page's address with its filters, without a focus. */
  href: string;
  text: { label: string; placeholder: string; clear: string };
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [value, setValue] = useState(focus ?? "");
  const [shown, setShown] = useState(focus);
  if (focus !== shown) {
    setShown(focus);
    setValue(focus ?? "");
  }
  const offered = new Map(options.map((option) => [nameKey(option), option]));
  const open = (name: string | null) =>
    startTransition(() => {
      const query = name
        ? `${href.includes("?") ? "&" : "?"}focus=${encodeURIComponent(name)}`
        : "";
      router.push(`${href}${query}`, { scroll: false });
    });
  const choose = (typed: string) => {
    setValue(typed);
    const option = offered.get(nameKey(typed));
    if (option && option !== focus) open(option);
  };
  return (
    <div className="flex flex-col gap-1 text-sm" aria-busy={pending}>
      <label htmlFor="stats-focus" className="text-muted-foreground">
        {text.label}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          id="stats-focus"
          list="stats-focus-options"
          value={value}
          onChange={(event) => choose(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && value.trim()) open(value.trim());
          }}
          placeholder={text.placeholder}
          autoComplete="off"
          className="w-80 max-w-full"
        />
        <datalist id="stats-focus-options">
          {options.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
        {(focus || value) && (
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => {
              setValue("");
              if (focus) open(null);
            }}
          >
            <X aria-hidden />
            {text.clear}
          </Button>
        )}
      </div>
    </div>
  );
}
