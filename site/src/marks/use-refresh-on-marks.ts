import { useRouter } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore, useTransition } from "react";
import { markedConcerts } from "@/marks/marked-concerts";

// Several quick unmarks redraw the page once.
const SETTLE_MS = 400;
const none = () => 0;

/** Redraws a page worked out on the server from the visitor's marks once they change, here or
 * on another page while this one was kept hidden. If what last had focus went with the redraw,
 * as an unmarked row's button does, focus moves to the first of `focusIds` still on the page. */
export function useRefreshOnMarks(focusIds: readonly string[]) {
  const router = useRouter();
  const saved = useSyncExternalStore(markedConcerts.watch, markedConcerts.saved, none);
  // Not `saved`: a page brought back by Back, or read while a save was still out, may be older
  // than the changes made so far, so any change in this tab redraws it once.
  const drawnAt = useRef(0);
  const refreshing = useRef(false);
  // A pressed button may be disabled while it saves, which drops focus to the page itself.
  const lastFocused = useRef<Element | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const remember = (event: FocusEvent) => {
      lastFocused.current = event.target instanceof Element ? event.target : null;
    };
    document.addEventListener("focusin", remember);
    return () => document.removeEventListener("focusin", remember);
  }, []);

  useEffect(() => {
    if (saved === drawnAt.current) return;
    const timer = setTimeout(() => {
      drawnAt.current = saved;
      refreshing.current = true;
      startTransition(() => router.refresh());
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [saved, router]);

  useEffect(() => {
    if (pending || !refreshing.current) return;
    refreshing.current = false;
    if (!lastFocused.current || lastFocused.current.isConnected) return;
    lastFocused.current = null;
    focusIds
      .map((id) => document.getElementById(id))
      .find(Boolean)
      // Left where the reader was: a mouse click focuses the button too.
      ?.focus({ preventScroll: true });
  }, [pending, focusIds]);
}
