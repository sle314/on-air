import { adminUrl, markerUrl } from "./lib/env";
import { ensureLogin, MARKER } from "./lib/logins";

await ensureLogin(adminUrl, markerUrl(), MARKER);
console.log("The site's login for concert marks and favorites is ready.");
