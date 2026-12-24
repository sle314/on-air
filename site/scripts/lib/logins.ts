import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import pg from "pg";
import { parse } from "pg-connection-string";

/** A login the site connects as: the group it joins, and the tables it may write rows of. */
export interface SiteLogin {
  group: string;
  writes: readonly string[];
}

export const READER: SiteLogin = { group: "audio_scraper_reader", writes: [] };
/** Adds and removes visitors' concert marks and favorites, and can change nothing else. */
export const MARKER: SiteLogin = {
  group: "audio_scraper_marker",
  writes: ["concert_marks", "favorites"],
};

const POWERS = `
select rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls
    or exists (
        select from pg_auth_members m join pg_roles g on g.oid = m.roleid
        where m.member = r.oid and g.rolname <> $2
    )
    or exists (select from pg_shdepend d where d.refobjid = r.oid)
    or has_database_privilege(r.oid, current_database(), 'CREATE')
    or has_schema_privilege(r.oid, 'public', 'CREATE')
    or exists (
        select from pg_tables t
        where t.schemaname = 'public' and (
            has_table_privilege(r.oid, format('%I.%I', t.schemaname, t.tablename),
                case when t.tablename = any($3) then 'TRUNCATE' else 'DELETE, TRUNCATE' end)
            -- A grant on only some columns escapes has_table_privilege.
            or has_any_column_privilege(r.oid, format('%I.%I', t.schemaname, t.tablename),
                case when t.tablename = any($3) then 'UPDATE' else 'INSERT, UPDATE' end)
        )
    ) as powerful
from pg_roles r where r.rolname = $1
`;

export class UnsafeLoginError extends Error {}

const SCRAM_ITERATIONS = 4096;

/** The SCRAM-SHA-256 verifier Postgres would store, so the password itself never reaches the
 * server, its statement log or pg_stat_activity. */
export function scramVerifier(password: string, salt = randomBytes(16)): string {
  const salted = pbkdf2Sync(password, salt, SCRAM_ITERATIONS, 32, "sha256");
  const hmac = (text: string) => createHmac("sha256", salted).update(text).digest();
  const storedKey = createHash("sha256").update(hmac("Client Key")).digest("base64");
  const serverKey = hmac("Server Key").toString("base64");
  const iterationsAndSalt = [SCRAM_ITERATIONS, salt.toString("base64")].join(":");
  return ["SCRAM-SHA-256", iterationsAndSalt, [storedKey, serverKey].join(":")].join("$");
}

/** Neon hashes passwords itself and refuses a ready-made verifier. */
const PLAINTEXT_ONLY = "only supports being given plaintext passwords";

interface Queryable {
  query(text: string): Promise<unknown>;
  escapeLiteral(text: string): string;
}

/** Sends the password's verifier, or the password itself where the server accepts only that. */
export async function setPassword(
  client: Queryable,
  statement: (password: string) => string,
  password: string,
): Promise<void> {
  try {
    await client.query(statement(client.escapeLiteral(scramVerifier(password))));
  } catch (error) {
    if (!(error instanceof Error && error.message.includes(PLAINTEXT_ONLY))) throw error;
    await client.query(statement(client.escapeLiteral(password)));
  }
}

/** Creates a site login from its URL, or resets its password; refuses any role that could do
 * more than the login should, so it can never take over the pipeline's own role. */
export async function ensureLogin(adminUrl: string, url: string, login: SiteLogin): Promise<void> {
  const wanted = parse(url);
  const admin = parse(adminUrl);
  if (!wanted.user || !wanted.password)
    throw new UnsafeLoginError("the login's URL needs a user and password");
  if (wanted.user === admin.user)
    throw new UnsafeLoginError("the login's URL must not use the admin role");
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  try {
    const found = await client.query<{ powerful: boolean }>(POWERS, [
      wanted.user,
      login.group,
      login.writes,
    ]);
    const name = client.escapeIdentifier(wanted.user);
    const group = client.escapeIdentifier(login.group);
    if (!found.rows[0]) {
      await ensureGroup(client, group);
      await setPassword(
        client,
        (password) => `create role ${name} login password ${password} in role ${group}`,
        wanted.password,
      );
      return;
    }
    if (found.rows[0].powerful) {
      throw new UnsafeLoginError(
        `role ${wanted.user} can do more than it should; use another name`,
      );
    }
    await setPassword(
      client,
      (password) => `alter role ${name} login password ${password}`,
      wanted.password,
    );
    await client.query(`grant ${group} to ${name}`);
  } finally {
    await client.end();
  }
}

/** A hosted database migrates as a login that can't make roles, so the group is made here
 * first; the migration that grants it its tables makes it too where it can. */
async function ensureGroup(client: pg.Client, group: string): Promise<void> {
  try {
    await client.query(`create role ${group} nologin`);
  } catch (error) {
    if (!(error instanceof pg.DatabaseError && TAKEN.includes(error.code ?? ""))) throw error;
  }
}

// Made already, or by a migration at the same moment.
const TAKEN = ["42710", "23505"];
