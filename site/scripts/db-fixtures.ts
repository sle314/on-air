import { adminUrl, markerUrl, readerUrl } from "./lib/env";
import { FIXTURES_DATABASE, loadSampleDatabase } from "./lib/fixtures";
import { ensureLogin, MARKER, READER } from "./lib/logins";

// The fixture logins' passwords are in this repository (e2e/sign-in.env), so a local server only.
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(adminUrl).hostname)) {
  throw new Error("pnpm db:fixtures loads a local database only; DATABASE_ADMIN_URL is not local.");
}
const fixtures = await loadSampleDatabase(adminUrl, FIXTURES_DATABASE);
await ensureLogin(fixtures, readerUrl(), READER);
await ensureLogin(fixtures, markerUrl(), MARKER);
console.log(`Loaded the sample data into ${FIXTURES_DATABASE}.`);
