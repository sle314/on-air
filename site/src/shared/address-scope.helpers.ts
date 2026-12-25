/** The query after a filter changes, back on the first page; an empty value clears the filter. */
export function nextAddress(
  search: string | URLSearchParams,
  param: string,
  value: string | null,
): URLSearchParams {
  const next = new URLSearchParams(search);
  next.delete("page");
  if (value) next.set(param, value);
  else next.delete(param);
  return next;
}
