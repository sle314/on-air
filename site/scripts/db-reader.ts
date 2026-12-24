import { adminUrl, readerUrl } from "./lib/env";
import { ensureLogin, READER } from "./lib/logins";

await ensureLogin(adminUrl, readerUrl(), READER);
console.log("The site's read-only login is ready.");
