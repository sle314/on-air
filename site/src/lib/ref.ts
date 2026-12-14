import { parseRef } from "./urls";

/** The record an "<id>-<slug>" route segment names, or undefined when it names none. */
export async function fromRef<T>(
  params: Promise<{ ref: string }>,
  find: (id: number) => Promise<T | undefined>,
): Promise<T | undefined> {
  const ref = parseRef((await params).ref);
  return ref ? find(ref.id) : undefined;
}
