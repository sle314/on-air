import pg from "pg";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import {
  deleteVisitorData,
  isMarked,
  MOST_MARKS,
  markConcert,
  markedEventIds,
  unmarkConcert,
} from "@/marks/marks";
import { databaseUrl, marksUrl, query, skipWithoutDatabase, testAdminUrl } from "@/testing/db";

/** Two events of a kind from the sample data. */
async function eventIds(kind: string): Promise<[number, number]> {
  const found = await query<{ id: number }>(
    databaseUrl ?? "",
    "select id::int as id from events where kind = $1 order by id limit 2",
    [kind],
  );
  const [first, second] = found.map((row) => row.id);
  if (first === undefined || second === undefined) throw new Error(`the sample needs two ${kind}s`);
  return [first, second];
}

describe.skipIf(skipWithoutDatabase)("concert marks", () => {
  const db = new pg.Pool({ connectionString: marksUrl ?? "" });
  // Only this file's visitors: the logins' test marks a concert of its own meanwhile.
  afterEach(() =>
    query(
      testAdminUrl(),
      "delete from concert_marks where person in ('someone', 'someone else', 'busy')",
    ),
  );
  afterAll(() => db.end());

  it("marks and unmarks a concert, once however often it is asked", async () => {
    const [concert] = await eventIds("concert");
    expect(await markConcert(db, "someone", concert)).toBe(true);
    expect(await markConcert(db, "someone", concert)).toBe(true);
    expect(await isMarked(db, "someone", concert)).toBe(true);
    expect(await isMarked(db, "someone else", concert)).toBe(false);
    const stored = await query(
      testAdminUrl(),
      "select person, source from concert_marks where person like 'someone%'",
    );
    expect(stored).toEqual([{ person: "someone", source: "concerts" }]);
    await unmarkConcert(db, "someone", concert);
    expect(await isMarked(db, "someone", concert)).toBe(false);
  });

  it("marks only concerts on the site", async () => {
    const [episode] = await eventIds("radio");
    expect(await markConcert(db, "someone", episode)).toBe(false);
    expect(await markConcert(db, "someone", 999_999_999)).toBe(false);
    const stored = "select * from concert_marks where person = 'someone'";
    expect(await query(testAdminUrl(), stored)).toEqual([]);
  });

  it("stops at the most marks anyone may have", async () => {
    const [concert] = await eventIds("concert");
    await query(
      testAdminUrl(),
      "insert into concert_marks (person, source, external_id)" +
        " select 'busy', 'elsewhere', n::text from generate_series(1, $1) n",
      [MOST_MARKS],
    );
    expect(await markConcert(db, "busy", concert)).toBe(false);
    expect(await markConcert(db, "someone", concert)).toBe(true);
  });

  it("deletes every mark of one visitor and no one else's", async () => {
    const [first, second] = await eventIds("concert");
    await markConcert(db, "someone", first);
    await markConcert(db, "someone", second);
    await markConcert(db, "someone else", first);
    await deleteVisitorData(db, "someone");
    expect(await isMarked(db, "someone", first)).toBe(false);
    expect(await isMarked(db, "someone", second)).toBe(false);
    expect(await isMarked(db, "someone else", first)).toBe(true);
  });

  it("lists the visitor's marked concerts that are on the site", async () => {
    const [first, second] = await eventIds("concert");
    await markConcert(db, "someone", first);
    await markConcert(db, "someone", second);
    await query(
      testAdminUrl(),
      "insert into concert_marks (person, source, external_id) values ('someone', 'gone', 'x')",
    );
    expect((await markedEventIds(db, "someone")).toSorted()).toEqual([first, second].toSorted());
    expect(await markedEventIds(db, "someone else")).toEqual([]);
  });
});
