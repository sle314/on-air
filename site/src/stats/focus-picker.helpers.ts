import { locale } from "@/i18n/index";
export interface SongOption {
  /** "Title – Artist", as the song field shows it. */
  label: string;
  /** Fills the artist field on pick: the picked artist if credited, else the first credited. */
  artist: string | null;
}

/** The artist and song a pick leaves in the page's address. */
export interface FocusPick {
  artist?: string | null;
  song?: string | null;
}

export interface FocusChoices {
  artist: string | null;
  song: string | null;
  artists: string[];
  songs: SongOption[];
  /** The names in `artists` credited on the picked song, so picking one of them keeps it. */
  songArtists: string[];
}

/** Ignores case and surrounding space; Enter leaves accents and punctuation to the server. */
export function named<T>(
  options: T[],
  nameOf: (option: T) => string,
  value: string,
): T | undefined {
  const wanted = value.trim().toLocaleLowerCase(locale);
  return (
    options.find((option) => nameOf(option) === value) ??
    options.find((option) => nameOf(option).toLocaleLowerCase(locale) === wanted)
  );
}

/** What picking `value` in the artist field opens, or null when it names no other artist. */
export function artistPick(choices: FocusChoices, value: string): FocusPick | null {
  const found = named(choices.artists, (name) => name, value);
  if (!found || found === choices.artist) return null;
  return { artist: found, song: choices.songArtists.includes(found) ? choices.song : null };
}

/** What picking `value` in the song field opens, or null when it names no other song. */
export function songPick(choices: FocusChoices, value: string): FocusPick | null {
  const found = named(choices.songs, (option) => option.label, value);
  if (!found || found.label === choices.song) return null;
  return { artist: found.artist ?? choices.artist, song: found.label };
}

/** The page's address, which may already have a query, with the pick added to it. */
export function focusHref(href: string, pick: FocusPick): string {
  const search = new URLSearchParams();
  if (pick.artist) search.set("artist", pick.artist);
  if (pick.song) search.set("song", pick.song);
  const query = search.toString();
  return query ? `${href}${href.includes("?") ? "&" : "?"}${query}` : href;
}

/** Chrome on Android freezes on a list of thousands, and a phone shows a few at a time; any
 * more than this is narrowed by typing. */
export const MAX_SUGGESTIONS = 20;

const loose = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase(locale);

/** The names a field offers for what is typed in it, in the order given: those holding it,
 * ignoring case and accents, so never fewer than the browser would show itself, and at most
 * `limit`. */
export function suggestions(options: string[], typed: string, limit = MAX_SUGGESTIONS): string[] {
  const wanted = loose(typed.trim());
  const found: string[] = [];
  for (const option of options) {
    if (found.length === limit) break;
    if (loose(option).includes(wanted)) found.push(option);
  }
  return found;
}

/** The artist field's id, where "Clear both" leaves focus once its own button has gone. */
export const ARTIST_FIELD_ID = "stats-artist";
