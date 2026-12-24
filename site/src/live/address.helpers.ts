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

/** A filter one link turns on and off, with the link's text for each. */
export interface ToggleChoice {
  param: string;
  value: string;
  askText: string;
  clearText: string;
  /** Whether turning it on would leave out some rows but not all; once on, it shows anyway. */
  offered: boolean;
}

/** The parts of a click that tell a plain one from one opening a tab or a menu. */
interface Click {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  preventDefault: () => void;
}

/** The link's address and text for the filter's other state. A plain click goes there through
 * the shared query, so a pick still loading is kept; others open a tab or copy as links do. */
export function toggleLink(
  toggle: ToggleChoice,
  asked: URLSearchParams,
  hrefOf: (param: string, value: string | null) => string,
  go: (param: string, value: string | null) => void,
) {
  const on = asked.get(toggle.param) === toggle.value;
  if (!on && !toggle.offered) return null;
  const next = on ? null : toggle.value;
  return {
    href: hrefOf(toggle.param, next),
    text: on ? toggle.clearText : toggle.askText,
    follow: (event: Click) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      event.preventDefault();
      go(toggle.param, next);
    },
  };
}
