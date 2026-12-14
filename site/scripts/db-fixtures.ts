import { adminUrl, readerUrl } from "./lib/env";
import { FIXTURES_DATABASE, loadSampleDatabase } from "./lib/fixtures";
import { ensureReader } from "./lib/reader";

await ensureReader(await loadSampleDatabase(adminUrl, FIXTURES_DATABASE), readerUrl());
console.log(`Loaded the sample data into ${FIXTURES_DATABASE}.`);
