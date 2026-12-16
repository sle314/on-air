import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { query, skipWithoutDatabase, testAdminUrl } from "@/testing/db";
import { withDatabase } from "../../scripts/lib/fixtures";
import { ensureReader, UnsafeReaderError } from "../../scripts/lib/reader";

describe.skipIf(skipWithoutDatabase)("the site's read-only login", () => {
  const admin = testAdminUrl();
  const created: string[] = [];

  function role(): string {
    const name = `site_test_${randomBytes(4).toString("hex")}`;
    created.push(name);
    return name;
  }

  function loginUrl(name: string, password: string): string {
    const url = new URL(admin);
    url.username = name;
    url.password = encodeURIComponent(password);
    return url.toString();
  }

  afterEach(async () => {
    for (const name of created.splice(0)) {
      await query(admin, `drop owned by ${name}; drop role if exists ${name}`);
    }
  });

  it("is created from the URL and can then only read", async () => {
    const name = role();
    const url = loginUrl(name, "it's@100% safe");
    await ensureReader(admin, url);
    expect(await query(url, "select count(*)::int as n from shows")).toEqual([{ n: 1 }]);
    await expect(query(url, "delete from plays")).rejects.toMatchObject({ code: "42501" });
    await ensureReader(admin, loginUrl(name, "a new one"));
    expect(await query(loginUrl(name, "a new one"), "select 1 as ok")).toEqual([{ ok: 1 }]);
  });

  it("refuses the admin's own role", async () => {
    const own = new URL(admin);
    await expect(ensureReader(admin, own.toString())).rejects.toThrow(UnsafeReaderError);
  });

  it.each([
    ["a member of the pipeline's role", (name: string) => `grant audio_scraper to ${name}`],
    ["one allowed to insert", (name: string) => `grant insert on plays to ${name}`],
    ["one that may create databases", (name: string) => `alter role ${name} createdb`],
  ])("refuses %s", async (_, grant) => {
    const name = role();
    await query(admin, `create role ${name} login password 'x'`);
    await query(admin, grant(name));
    await expect(ensureReader(admin, loginUrl(name, "y"))).rejects.toThrow(UnsafeReaderError);
  });

  it("refuses a role owning objects in another database", async () => {
    const name = role();
    const other = `${name}_db`;
    await query(admin, `create role ${name} login password 'x'`);
    await query(admin, `create database ${other} owner ${name}`);
    try {
      await expect(ensureReader(admin, loginUrl(name, "y"))).rejects.toThrow(UnsafeReaderError);
    } finally {
      await query(withDatabase(admin, "postgres"), `drop database ${other}`);
    }
  });
});
