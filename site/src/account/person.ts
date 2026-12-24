import { createHmac } from "node:crypto";

/** Who a visitor is in the marks table: a keyed hash of their Google account's id, so the
 * table holds nothing Google could tie back to them without the key. The key must never
 * change, or every mark loses its visitor. */
export function personOf(googleId: string, key: string): string {
  return createHmac("sha256", key).update(`google:${googleId}`).digest("hex");
}
