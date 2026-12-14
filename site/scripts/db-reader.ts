import { adminUrl, readerUrl } from "./lib/env";
import { ensureReader } from "./lib/reader";

await ensureReader(adminUrl, readerUrl());
console.log("The site's read-only login is ready.");
