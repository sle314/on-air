"use client";

import { Minus, Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/utils";

/** A list showing its first entries, with buttons to show more each time and to fold it back.
 * Once grown, it scrolls within its own space instead of pushing the page down. */
export function MoreList({
  items,
  more,
  less,
  first = 5,
  step = 10,
}: {
  items: ReactNode[];
  more: string;
  less: string;
  first?: number;
  step?: number;
}) {
  const [shown, setShown] = useState(first);
  const grown = shown > first;
  return (
    <>
      <ol className={cn("space-y-1.5", grown && "max-h-72 overflow-y-auto pr-2")}>
        {items.slice(0, shown)}
      </ol>
      {(items.length > shown || grown) && (
        <div className="-ml-2 flex gap-1">
          {items.length > shown && (
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={() => setShown(shown + step)}
            >
              <Plus aria-hidden />
              {more}
            </Button>
          )}
          {grown && (
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={() => setShown(first)}
            >
              <Minus aria-hidden />
              {less}
            </Button>
          )}
        </div>
      )}
    </>
  );
}
