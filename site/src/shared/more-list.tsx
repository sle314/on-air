"use client";

import { Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/shared/ui/button";

/** A list showing its first entries, with a button that shows more each time. */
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
  return (
    <>
      <ol className="space-y-1.5">{items.slice(0, shown)}</ol>
      {items.length > shown && (
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 text-muted-foreground"
          onClick={() => setShown(shown + step)}
        >
          <Plus aria-hidden />
          {more}
        </Button>
      )}
    </>
  );
}
