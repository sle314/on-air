import { decoded } from "@/shared/urls";
import { getShow } from "@/show/queries";

/** The show a `[slug]` route segment names, or undefined when it names none. */
export async function showFromParams(params: Promise<{ slug: string }>) {
  return getShow(decoded((await params).slug));
}
