import { describe, expect, it, vi } from "vitest";
import { createMarkedSet, type MarkSource } from "@/marks/marked-store";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

function sourceWith(overrides: Partial<MarkSource<number>> = {}) {
  const source: MarkSource<number> = {
    load: vi.fn(async () => [1]),
    set: vi.fn(async (_id: number, marked: boolean) => marked),
    hasHint: vi.fn(() => true),
    clearHint: vi.fn(),
    ...overrides,
  };
  return source;
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe("a store keyed by id", () => {
  it("loads once, for every subscriber, and tells each key's state", async () => {
    const source = sourceWith();
    const marks = createMarkedSet(source);
    expect(marks.stateOf(1)).toBe("checking");
    marks.subscribe(() => {});
    marks.subscribe(() => {});
    await settle();
    expect(source.load).toHaveBeenCalledTimes(1);
    expect([marks.stateOf(1), marks.stateOf(2), marks.phase()]).toEqual([
      "marked",
      "unmarked",
      "loaded",
    ]);
  });

  it("asks nothing and shows nothing without the signed-in cookie", async () => {
    const source = sourceWith({ hasHint: () => false });
    const marks = createMarkedSet(source);
    marks.subscribe(() => {});
    await settle();
    expect(source.load).not.toHaveBeenCalled();
    expect([marks.stateOf(1), marks.phase()]).toEqual(["hidden", "signed-out"]);
  });

  it("gives the same answer until something changes, as useSyncExternalStore needs", () => {
    const marks = createMarkedSet(sourceWith());
    expect(marks.stateOf(1)).toBe(marks.stateOf(1));
    expect(marks.phase()).toBe(marks.phase());
  });

  it("marks at once, keeps what the server says, and counts it", async () => {
    const pending = deferred<boolean | null>();
    const marks = createMarkedSet(sourceWith({ set: () => pending.promise }));
    marks.subscribe(() => {});
    await settle();
    const outcome = marks.toggle(2);
    expect([marks.stateOf(2), marks.saved()]).toEqual(["marked", 0]);
    pending.resolve(true);
    expect(await outcome).toBe("saved");
    expect([marks.stateOf(2), marks.saved()]).toEqual(["marked", 1]);
  });

  it("goes back when saving fails, and counts nothing", async () => {
    const marks = createMarkedSet(sourceWith({ set: () => Promise.reject(new Error("x")) }));
    marks.subscribe(() => {});
    await settle();
    expect(await marks.toggle(1)).toBe("failed");
    expect([marks.stateOf(1), marks.saved()]).toEqual(["marked", 0]);
  });

  it("says when the server refused a mark, as at the most one may keep", async () => {
    const marks = createMarkedSet(sourceWith({ set: async () => false }));
    marks.subscribe(() => {});
    await settle();
    expect(await marks.toggle(2)).toBe("refused");
    expect([marks.stateOf(2), marks.saved()]).toEqual(["unmarked", 0]);
  });

  it("leaves every key usable as unmarked when the load fails", async () => {
    const marks = createMarkedSet(sourceWith({ load: () => Promise.reject(new Error("x")) }));
    marks.subscribe(() => {});
    await settle();
    expect([marks.phase(), marks.stateOf(1)]).toEqual(["failed", "unmarked"]);
  });

  it("tries the load again on the next page once it failed", async () => {
    let calls = 0;
    const marks = createMarkedSet(
      sourceWith({ load: async () => (calls++ === 0 ? Promise.reject(new Error("x")) : [1]) }),
    );
    marks.subscribe(() => {})();
    await settle();
    marks.subscribe(() => {});
    await settle();
    expect([calls, marks.phase(), marks.stateOf(1)]).toEqual([2, "loaded", "marked"]);
  });

  it("loads again on the next page, for marks changed elsewhere, but not within one page", async () => {
    const answers = [[1], [2]];
    const source = sourceWith({ load: vi.fn(async () => answers.shift() ?? []) });
    const marks = createMarkedSet(source);
    const leave = marks.subscribe(() => {});
    marks.subscribe(() => {});
    await settle();
    expect(source.load).toHaveBeenCalledTimes(1);
    leave();
    marks.subscribe(() => {});
    await settle();
    expect(source.load).toHaveBeenCalledTimes(1);
  });

  it("reloads on demand, as for a page brought back from the back-forward cache", async () => {
    const answers: (number[] | null)[] = [[1], null];
    const load = vi.fn(async () => answers.shift() ?? null);
    const marks = createMarkedSet(sourceWith({ load }));
    marks.subscribe(() => {});
    await settle();
    marks.reload();
    expect(marks.stateOf(1)).toBe("checking");
    await settle();
    expect([load.mock.calls.length, marks.phase(), marks.stateOf(1)]).toEqual([
      2,
      "signed-out",
      "hidden",
    ]);
  });

  it("shows the newest click while an older one's answer comes back", async () => {
    const answers: ((value: boolean) => void)[] = [];
    const set = () => new Promise<boolean | null>((resolve) => answers.push(resolve));
    const marks = createMarkedSet(sourceWith({ load: async () => [], set }));
    marks.subscribe(() => {});
    await settle();
    const first = marks.toggle(2);
    const second = marks.toggle(2);
    answers[0]?.(true);
    await first;
    expect(marks.stateOf(2)).toBe("unmarked");
    answers[1]?.(false);
    await second;
    expect([marks.stateOf(2), marks.saved()]).toEqual(["unmarked", 2]);
  });

  it("asks again on the next page once the visitor signed in elsewhere", async () => {
    let hint = false;
    const load = vi.fn(async () => [1]);
    const marks = createMarkedSet(sourceWith({ load, hasHint: () => hint }));
    marks.subscribe(() => {})();
    hint = true;
    marks.subscribe(() => {});
    await settle();
    expect([load.mock.calls.length, marks.stateOf(1)]).toEqual([1, "marked"]);
  });

  it("forgets on the next page a mark taken away elsewhere", async () => {
    const answers = [[1], [2]];
    const marks = createMarkedSet(sourceWith({ load: async () => answers.shift() ?? [] }));
    marks.subscribe(() => {})();
    await settle();
    marks.subscribe(() => {});
    await settle();
    expect([marks.stateOf(1), marks.stateOf(2)]).toEqual(["unmarked", "marked"]);
  });

  it("takes a null answer as signed out, and forgets the cookie so later pages ask nothing", async () => {
    const source = sourceWith({ load: async () => null });
    const marks = createMarkedSet(source);
    marks.subscribe(() => {});
    await settle();
    expect([marks.phase(), marks.stateOf(1)]).toEqual(["signed-out", "hidden"]);
    expect(source.clearHint).toHaveBeenCalled();
  });

  it("keeps a change made while the load was out over the load's older answer", async () => {
    const loading = deferred<number[] | null>();
    const marks = createMarkedSet(sourceWith({ load: () => loading.promise }));
    marks.subscribe(() => {});
    await marks.unmark(1);
    loading.resolve([1]);
    await settle();
    expect(marks.stateOf(1)).toBe("unmarked");
  });

  it("unmarks without loading, for a page that already knows what is marked", async () => {
    const source = sourceWith();
    const marks = createMarkedSet(source);
    const heard = vi.fn();
    marks.watch(heard);
    expect(await marks.unmark(1)).toBe("saved");
    expect(source.load).not.toHaveBeenCalled();
    expect(source.set).toHaveBeenCalledWith(1, false);
    expect([marks.saved(), heard.mock.calls.length > 0]).toEqual([1, true]);
  });
});

describe("a store keyed by text", () => {
  it("marks by key just as by id", async () => {
    const marks = createMarkedSet<string>({
      load: async () => ["song:a"],
      set: async (_key, marked) => marked,
      hasHint: () => true,
      clearHint: () => {},
    });
    marks.subscribe(() => {});
    await settle();
    expect(await marks.toggle("artist:b")).toBe("saved");
    expect([marks.stateOf("song:a"), marks.stateOf("artist:b"), marks.stateOf("x")]).toEqual([
      "marked",
      "marked",
      "unmarked",
    ]);
  });
});
