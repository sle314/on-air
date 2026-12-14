import { createHash, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { LOADED_DATA } from "@/db/cache";

const digest = (text: string) => createHash("sha256").update(text).digest();

/** Called by `load` once its data is committed: every cached query is read afresh on its next
 * use, so no page mixes data from before and after the load. */
export async function POST(request: Request): Promise<Response> {
  const token = process.env.REFRESH_TOKEN;
  if (!token) return new Response(null, { status: 404 });
  const given = digest(request.headers.get("authorization") ?? "");
  if (!timingSafeEqual(given, digest(`Bearer ${token}`))) {
    return new Response(null, { status: 401 });
  }
  revalidateTag(LOADED_DATA, { expire: 0 });
  return new Response(null, { status: 204 });
}
