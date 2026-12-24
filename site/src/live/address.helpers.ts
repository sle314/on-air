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

/** The server's choice answers the loaded address, so it gives way while another loads. */
export function shownChoice(
  picker: { param: string; picked?: string },
  asked: URLSearchParams,
  loaded: URLSearchParams,
): string {
  const value = asked.get(picker.param);
  return (value === loaded.get(picker.param) ? picker.picked : undefined) ?? value ?? "";
}
