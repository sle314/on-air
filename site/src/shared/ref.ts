import { decoded, parseRef } from "./urls";

/** The record an "<id>-<slug>" route segment names, or undefined when it names none. */
export async function fromRef<T>(
  params: Promise<{ ref: string }>,
  find: (id: number) => Promise<T | undefined>,
): Promise<T | undefined> {
  const ref = parseRef((await params).ref);
  return ref ? find(ref.id) : undefined;
}

/** The record a slug route segment names, or undefined when it names none. */
export async function fromSlug<T>(
  params: Promise<{ ref: string }>,
  idOf: (slug: string) => Promise<number | undefined>,
  find: (id: number) => Promise<T | undefined>,
): Promise<T | undefined> {
  const id = await idOf(decoded((await params).ref));
  return id === undefined ? undefined : find(id);
}
