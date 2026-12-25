/** How a page shows one thing's mark: nothing (signed out, or not yet known on the server),
 * waiting for the visitor's marks, or marked or not. */
export type MarkState = "hidden" | "checking" | "marked" | "unmarked";

/** Where the visitor's marks come from, so tests can stand in for the server. */
export interface MarkSource<K extends string | number> {
  /** What the visitor marked; null when no one is signed in. */
  load(): Promise<K[] | null>;
  /** Marks or unmarks; whether it is marked now, "full" when refused for holding the most
   * one may keep, or null when no one is signed in. */
  set(key: K, marked: boolean): Promise<boolean | "full" | null>;
  /** Whether the page's own cookie says someone is signed in. */
  hasHint(): boolean;
  /** Told when the server says no one is signed in. */
  signedOut(): void;
}

// What a server draws for every visitor, before any session is read.
export const hiddenOnServer = () => "hidden" as const;
export const signedOutOnServer = () => "signed-out" as const;

/** What became of a change: saved, failed, refused by the server, full (the visitor holds the
 * most marks one may keep), or not made, as no one is signed in. */
export type MarkOutcome = "saved" | "failed" | "refused" | "full" | "signed-out";

type Phase = "idle" | "loading" | "loaded" | "failed" | "signed-out";

/** Where a page stands with the visitor's marks. */
export type MarkPhase = Exclude<Phase, "idle">;

/** One visitor's marks of one kind for the whole page, loaded once and shared by every mark
 * on it. */
export function createMarkedSet<K extends string | number>(source: MarkSource<K>) {
  let phase: Phase = "idle";
  const marked = new Set<K>();
  // Changed while the load was out: its answer is older than these.
  const changedSinceLoad = new Set<K>();
  let saved = 0;
  // Each key's newest change: an older one's answer must not redraw over it.
  const newest = new Map<K, number>();
  let changes = 0;
  // Bumped by each load and by forgetting, so only the newest load's answer counts.
  let loads = 0;
  const listeners = new Set<() => void>();
  let subscribers = 0;
  const emit = () => {
    for (const listener of listeners) listener();
  };

  const forget = () => {
    loads += 1;
    newest.clear();
    if (phase === "signed-out" && marked.size === 0) return;
    phase = "signed-out";
    marked.clear();
    emit();
  };

  const signedOut = () => {
    forget();
    source.signedOut();
  };

  const load = () => {
    if (phase !== "idle") return;
    if (!source.hasHint()) {
      phase = "signed-out";
      return;
    }
    phase = "loading";
    changedSinceLoad.clear();
    loads += 1;
    const mine = loads;
    source.load().then(
      (keys) => {
        if (mine !== loads) return;
        if (keys === null) return signedOut();
        for (const key of marked) if (!changedSinceLoad.has(key)) marked.delete(key);
        for (const key of keys) if (!changedSinceLoad.has(key)) marked.add(key);
        phase = "loaded";
        emit();
      },
      () => {
        if (mine !== loads) return;
        phase = "failed";
        emit();
      },
    );
  };

  const show = (key: K, isMarked: boolean) => {
    changedSinceLoad.add(key);
    if (isMarked) marked.add(key);
    else marked.delete(key);
    emit();
  };

  const change = async (key: K, wanted: boolean): Promise<MarkOutcome> => {
    const before = marked.has(key);
    changes += 1;
    const mine = changes;
    newest.set(key, mine);
    const showIfNewest = (isMarked: boolean) => {
      if (newest.get(key) === mine) show(key, isMarked);
    };
    show(key, wanted);
    try {
      const now = await source.set(key, wanted);
      if (now === null) {
        signedOut();
        return "signed-out";
      }
      if (now === "full") {
        showIfNewest(false);
        return "full";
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
  const phaseNow = (): MarkPhase => {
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
    stateOf(key: K): MarkState {
      const now = phaseNow();
      if (now === "signed-out") return "hidden";
      if (now === "loading" && !changedSinceLoad.has(key)) return "checking";
      return marked.has(key) ? "marked" : "unmarked";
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
    /** Drops every mark and shows the page signed out; a load still out is ignored. */
    forget,
    toggle: (key: K) => change(key, !marked.has(key)),
    unmark: (key: K) => change(key, false),
  };
}

/** Reloads the store when the browser restores the page from its back-forward cache, whose
 * marks may be stale or another visitor's. */
export function reloadOnRestore(store: { reload(): void }): void {
  if (typeof window === "undefined") return;
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) store.reload();
  });
}

const forgetful = new Set<{ forget(): void }>();

/** Makes a page-wide store forget the visitor when any store hears they signed out;
 * `createMarkedSet` doesn't, so stores made in tests stay apart. */
export function forgetOnSignOut(store: { forget(): void }): void {
  forgetful.add(store);
}

export function forgetEveryStore(): void {
  for (const store of forgetful) store.forget();
}
