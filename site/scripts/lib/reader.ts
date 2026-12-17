import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import pg from "pg";
import { parse } from "pg-connection-string";

export const READER_GROUP = "audio_scraper_reader";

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
                'INSERT, UPDATE, DELETE, TRUNCATE')
        )
    ) as powerful
from pg_roles r where r.rolname = $1
`;

export class UnsafeReaderError extends Error {}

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

/** Creates the site's login from the reader URL, or resets its password; refuses any role
 * that could do more than read, so it can never take over the pipeline's own role. */
export async function ensureReader(adminUrl: string, readerUrl: string): Promise<void> {
  const reader = parse(readerUrl);
  const admin = parse(adminUrl);
  if (!reader.user || !reader.password)
    throw new UnsafeReaderError("DATABASE_URL needs a user and password");
  if (reader.user === admin.user)
    throw new UnsafeReaderError("DATABASE_URL must not use the admin role");
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  try {
    const found = await client.query<{ powerful: boolean }>(POWERS, [reader.user, READER_GROUP]);
    const name = client.escapeIdentifier(reader.user);
    if (!found.rows[0]) {
      await setPassword(
        client,
        (password) => `create role ${name} login password ${password} in role ${READER_GROUP}`,
        reader.password,
      );
      return;
    }
    if (found.rows[0].powerful) {
      throw new UnsafeReaderError(`role ${reader.user} can do more than read; use another name`);
    }
    await setPassword(
      client,
      (password) => `alter role ${name} login password ${password}`,
      reader.password,
    );
    await client.query(`grant ${READER_GROUP} to ${name}`);
  } finally {
    await client.end();
  }
}
