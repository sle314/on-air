import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { query, skipWithoutDatabase, testAdminUrl } from "@/testing/db";
import { withDatabase } from "../../scripts/lib/fixtures";
import { ensureLogin, MARKER, READER, UnsafeLoginError } from "../../scripts/lib/logins";

describe.skipIf(skipWithoutDatabase)("the site's logins", () => {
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
    await ensureLogin(admin, url, READER);
    expect(await query(url, "select count(*)::int as n from series")).toEqual([{ n: 4 }]);
    await expect(query(url, "delete from detections")).rejects.toMatchObject({ code: "42501" });
    await ensureLogin(admin, loginUrl(name, "a new one"), READER);
    expect(await query(loginUrl(name, "a new one"), "select 1 as ok")).toEqual([{ ok: 1 }]);
  });

  it("refuses the admin's own role, a member of the pipeline's, or one that may write", async () => {
    await expect(ensureLogin(admin, new URL(admin).toString(), READER)).rejects.toThrow(
      UnsafeLoginError,
    );
    for (const grant of [
      (name: string) => `grant audio_scraper to ${name}`,
      (name: string) => `grant insert on detections to ${name}`,
      (name: string) => `alter role ${name} createdb`,
    ]) {
      const name = role();
      await query(admin, `create role ${name} login password 'x'`);
      await query(admin, grant(name));
      await expect(ensureLogin(admin, loginUrl(name, "y"), READER)).rejects.toThrow(
        UnsafeLoginError,
      );
    }
  });

  it("makes the marks login, which may add and remove marks and favorites, and change nothing else", async () => {
    const name = role();
    const url = loginUrl(name, "marks");
    await ensureLogin(admin, url, MARKER);
    await query(
      url,
      "insert into concert_marks (person, source, external_id)" +
        " select 'login-test', source, external_id from events where kind = 'concert' limit 1",
    );
    const mine = "select person from concert_marks where person = 'login-test'";
    expect(await query(url, mine)).toEqual([{ person: "login-test" }]);
    await query(url, "delete from concert_marks where person = 'login-test'");
    await expect(query(url, "update concert_marks set person = 'x'")).rejects.toMatchObject({
      code: "42501",
    });
    await expect(query(url, "select count(*) from tracks")).rejects.toMatchObject({
      code: "42501",
    });
    await expect(query(url, "delete from events")).rejects.toMatchObject({ code: "42501" });
    await query(
      url,
      "insert into favorites (person, kind, ref)" +
        " select 'login-test', 'artist', slug from artists where slug is not null limit 1",
    );
    const favorited = "select count(*)::int as n from favorites where person = 'login-test'";
    expect(await query(url, favorited)).toEqual([{ n: 1 }]);
    await query(url, "delete from favorites where person = 'login-test'");
    await expect(query(url, "update favorites set person = 'x'")).rejects.toMatchObject({
      code: "42501",
    });
    await expect(query(url, "select name from artists limit 1")).rejects.toMatchObject({
      code: "42501",
    });
    await expect(query(url, "select count(*) from detections")).rejects.toMatchObject({
      code: "42501",
    });
    await ensureLogin(admin, url, MARKER);
  });

  it("keeps the two logins apart", async () => {
    const reader = role();
    await ensureLogin(admin, loginUrl(reader, "x"), READER);
    await expect(query(loginUrl(reader, "x"), "select * from concert_marks")).rejects.toMatchObject(
      { code: "42501" },
    );
    await expect(query(loginUrl(reader, "x"), "select * from favorites")).rejects.toMatchObject({
      code: "42501",
    });
    await expect(ensureLogin(admin, loginUrl(reader, "x"), MARKER)).rejects.toThrow(
      UnsafeLoginError,
    );
    const marker = role();
    await ensureLogin(admin, loginUrl(marker, "x"), MARKER);
    await expect(ensureLogin(admin, loginUrl(marker, "x"), READER)).rejects.toThrow(
      UnsafeLoginError,
    );
    const writer = role();
    await query(admin, `create role ${writer} login password 'x'`);
    await query(admin, `grant update on concert_marks to ${writer}`);
    await expect(ensureLogin(admin, loginUrl(writer, "y"), MARKER)).rejects.toThrow(
      UnsafeLoginError,
    );
    const columnWriter = role();
    await query(admin, `create role ${columnWriter} login password 'x'`);
    await query(admin, `grant update (slug) on artists to ${columnWriter}`);
    await expect(ensureLogin(admin, loginUrl(columnWriter, "y"), READER)).rejects.toThrow(
      UnsafeLoginError,
    );
  });

  it("refuses a role owning objects in another database", async () => {
    const name = role();
    const other = `${name}_db`;
    await query(admin, `create role ${name} login password 'x'`);
    await query(admin, `create database ${other} owner ${name}`);
    try {
      await expect(ensureLogin(admin, loginUrl(name, "y"), READER)).rejects.toThrow(
        UnsafeLoginError,
      );
    } finally {
      await query(withDatabase(admin, "postgres"), `drop database ${other}`);
    }
  });
});
