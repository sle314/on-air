import { useRouter } from "next/navigation";
import {
  type ChangeEvent,
  type KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  ARTIST_FIELD_ID,
  artistPick,
  type FocusChoices,
  type FocusPick,
  focusHref,
  songPick,
  suggestions,
} from "@/stats/focus-picker.helpers";

export function useFocusPicker(choices: FocusChoices, href: string) {
  const { artist, song, songs } = choices;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [typed, setTyped] = useState({ artist: artist ?? "", song: song ?? "" });
  const [shown, setShown] = useState({ artist, song });
  if (shown.artist !== artist || shown.song !== song) {
    setShown({ artist, song });
    setTyped({ artist: artist ?? "", song: song ?? "" });
  }
  const songLabels = useMemo(() => songs.map((option) => option.label), [songs]);

  const open = (pick: FocusPick) =>
    startTransition(() => {
      router.push(focusHref(href, pick), { scroll: false });
    });

  return {
    pending,
    typed,
    songLabels,
    bothPicked: Boolean(artist && song),
    chooseArtist: (value: string, picked: boolean) => {
      setTyped((now) => ({ ...now, artist: value }));
      const pick = picked && artistPick(choices, value);
      if (pick) open(pick);
      return Boolean(pick);
    },
    chooseSong: (value: string, picked: boolean) => {
      setTyped((now) => ({ ...now, song: value }));
      const pick = picked && songPick(choices, value);
      if (pick) open(pick);
      return Boolean(pick);
    },
    enterArtist: () => {
      const name = typed.artist.trim();
      if (name) open({ artist: name });
      return Boolean(name);
    },
    enterSong: () => {
      const name = typed.song.trim();
      if (name) open({ artist, song: name });
      return Boolean(name);
    },
    clearArtist: () => {
      setTyped((now) => ({ ...now, artist: "" }));
      if (artist) open({ song });
    },
    clearSong: () => {
      setTyped((now) => ({ ...now, song: "" }));
      if (song) open({ artist });
    },
    clearBoth: () => {
      document.getElementById(ARTIST_FIELD_ID)?.focus();
      setTyped({ artist: "", song: "" });
      open({});
    },
  };
}

export function useNameInput(
  id: string,
  value: string,
  options: string[],
  /** Each says whether it applied the field, which then lets go of focus. */
  onChange: (value: string, picked: boolean) => boolean,
  onEnter: () => boolean,
  onClear: () => void,
) {
  // Thousands of names: their options stay out of the page's markup until the field is used.
  const [used, setUsed] = useState(false);
  const offered = useMemo(() => (used ? suggestions(options, value) : []), [used, options, value]);
  const fieldRef = useRef<HTMLInputElement>(null);
  // A field focused before hydration missed its focus event.
  useEffect(() => {
    if (document.activeElement === fieldRef.current) setUsed(true);
  }, []);
  return {
    fieldRef,
    optionsId: `${id}-options`,
    offered,
    markUsed: () => setUsed(true),
    // The clear button goes once the field is empty, so focus moves to the field, not the page.
    clear: () => {
      fieldRef.current?.focus();
      onClear();
    },
    change: (event: ChangeEvent<HTMLInputElement>) => {
      const input = event.nativeEvent;
      // Typed letters and deletions are InputEvents; a list pick isn't one in Firefox
      // and is replacement text in Chrome, so anything else came whole.
      const typed =
        input instanceof InputEvent &&
        (input.inputType.startsWith("insertText") || input.inputType.startsWith("delete"));
      // Letting go closes the browser's list of names, and a phone's keyboard.
      if (onChange(event.target.value, !typed)) event.target.blur();
    },
    keyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== "Enter") return;
      // The field sits in the filters' form, which Enter would otherwise submit.
      event.preventDefault();
      if (onEnter()) event.currentTarget.blur();
    },
  };
}
