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

/** A filter one tick box turns on and off, named by what it keeps. */
export interface ToggleChoice {
  param: string;
  value: string;
  label: string;
  /** Whether turning it on would leave out some rows but not all; once on, it shows anyway. */
  offered: boolean;
}

/** The filter's tick box, ticked while the address has it; flipping it goes through the
 * shared query, so a pick still loading is kept. None when it would keep every row or none. */
export function toggleBox(
  toggle: ToggleChoice,
  asked: URLSearchParams,
  go: (param: string, value: string | null) => void,
) {
  const on = asked.get(toggle.param) === toggle.value;
  if (!on && !toggle.offered) return null;
  return {
    id: `toggle-${toggle.param}`,
    label: toggle.label,
    checked: on,
    flip: () => go(toggle.param, on ? null : toggle.value),
  };
}
