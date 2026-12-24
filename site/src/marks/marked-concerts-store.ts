/** How a page shows one concert's mark: nothing (signed out, or not yet known on the server),
 * waiting for the visitor's marks, or marked or not. */
export type MarkState = "hidden" | "checking" | "marked" | "unmarked";

/** Where the visitor's marks come from, so tests can stand in for the server. */
export interface MarkSource {
  /** The visitor's marked concerts; null when no one is signed in. */
  load(): Promise<number[] | null>;
  /** Marks or unmarks; whether it is marked now, or null when no one is signed in. */
  set(eventId: number, marked: boolean): Promise<boolean | null>;
  /** Whether the page's own cookie says someone is signed in. */
  hasHint(): boolean;
  clearHint(): void;
}

/** What became of a change: saved, failed, refused (as at the most marks one may keep), or
 * not made, as no one is signed in. */
export type MarkOutcome = "saved" | "failed" | "refused" | "signed-out";

type Phase = "idle" | "loading" | "loaded" | "failed" | "signed-out";

/** One visitor's marks for the whole page, loaded once and shared by every mark on it. */
export function createMarkedConcerts(source: MarkSource) {
  let phase: Phase = "idle";
  const marked = new Set<number>();
  // Changed while the load was out: its answer is older than these.
  const changedSinceLoad = new Set<number>();
  let saved = 0;
  // Each concert's newest change: an older one's answer must not redraw over it.
  const newest = new Map<number, number>();
  let changes = 0;
  const listeners = new Set<() => void>();
  let subscribers = 0;
  const emit = () => {
    for (const listener of listeners) listener();
  };

  const signedOut = () => {
    phase = "signed-out";
    marked.clear();
    source.clearHint();
    emit();
  };

  const load = () => {
    if (phase !== "idle") return;
    if (!source.hasHint()) {
      phase = "signed-out";
      return;
    }
    phase = "loading";
    changedSinceLoad.clear();
    source.load().then(
      (ids) => {
        if (ids === null) return signedOut();
        for (const id of marked) if (!changedSinceLoad.has(id)) marked.delete(id);
        for (const id of ids) if (!changedSinceLoad.has(id)) marked.add(id);
        phase = "loaded";
        emit();
      },
      () => {
        phase = "failed";
        emit();
      },
    );
  };

  const show = (eventId: number, isMarked: boolean) => {
    changedSinceLoad.add(eventId);
    if (isMarked) marked.add(eventId);
    else marked.delete(eventId);
    emit();
  };

  const change = async (eventId: number, wanted: boolean): Promise<MarkOutcome> => {
    const before = marked.has(eventId);
    changes += 1;
    const mine = changes;
    newest.set(eventId, mine);
    const showIfNewest = (isMarked: boolean) => {
      if (newest.get(eventId) === mine) show(eventId, isMarked);
    };
    show(eventId, wanted);
    try {
      const now = await source.set(eventId, wanted);
      if (now === null) {
        signedOut();
        return "signed-out";
      }
      showIfNewest(now);
      if (now !== wanted) return "refused";
      saved += 1;
      emit();
      return "saved";
    } catch {
      showIfNewest(before);
      return "failed";
    }
  };

  // A new page asks again, unless it is already asking or is signed out still.
  const isStale = () =>
    phase === "loaded" || phase === "failed" || (phase === "signed-out" && source.hasHint());

  /** Where the page stands: signed out, still waiting, or with the marks (or without, having
   * failed to get them). Before the first load, the cookie alone decides. */
  const phaseNow = (): Exclude<Phase, "idle"> => {
    if (phase !== "idle") return phase;
    return source.hasHint() ? "loading" : "signed-out";
  };

  return {
    /** For `useSyncExternalStore`: the first subscriber starts the load. A page opened once
     * every mark of the last one is gone loads again, for marks changed in another tab or
     * device, a load that failed, or a sign-in in another tab. */
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      if (subscribers === 0 && isStale()) phase = "idle";
      subscribers += 1;
      load();
      return () => {
        subscribers -= 1;
        listeners.delete(listener);
      };
    },
    /** Hears every change without starting a load, for a page that only unmarks. */
    watch(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    phase: phaseNow,
    stateOf(eventId: number): MarkState {
      const now = phaseNow();
      if (now === "signed-out") return "hidden";
      if (now === "loading" && !changedSinceLoad.has(eventId)) return "checking";
      return marked.has(eventId) ? "marked" : "unmarked";
    },
    /** How many changes the server has confirmed; a page worked out on the server redraws on
     * a new count. The load never counts. */
    saved: () => saved,
    /** Forgets what it knew and, with marks on the page, loads again: for a page brought back
     * from the browser's back-forward cache, which may be another visitor's by now. */
    reload() {
      if (phase === "loading") return;
      phase = "idle";
      marked.clear();
      if (subscribers > 0) load();
      emit();
    },
    toggle: (eventId: number) => change(eventId, !marked.has(eventId)),
    unmark: (eventId: number) => change(eventId, false),
  };
}

export type MarkedConcerts = ReturnType<typeof createMarkedConcerts>;
