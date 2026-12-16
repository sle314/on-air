"use client";

import { Plus } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/utils";

/** A list showing its first entries, with a button to show more each time. Once grown, it
 * scrolls within its own space, moving down to the new entries so they are seen. */
export function MoreList({
  items,
  more,
  first = 5,
  step = 10,
}: {
  items: ReactNode[];
  more: string;
  first?: number;
  step?: number;
}) {
  const [shown, setShown] = useState(first);
  const [added, setAdded] = useState<number | null>(null);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const lastSeen = added === null ? null : list.current?.children[added - 1];
    if (list.current && lastSeen instanceof HTMLElement) {
      list.current.scrollTo({ top: lastSeen.offsetTop, behavior: "smooth" });
    }
  }, [added]);
  return (
    <>
      <ol
        ref={list}
        className={cn("relative space-y-1.5", shown > first && "max-h-72 overflow-y-auto pr-2")}
      >
        {items.slice(0, shown)}
      </ol>
      {items.length > shown && (
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 text-muted-foreground"
          onClick={() => {
            setAdded(shown);
            setShown(shown + step);
          }}
        >
          <Plus aria-hidden />
          {more}
        </Button>
      )}
    </>
  );
}
