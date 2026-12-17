"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

export interface SongOption {
  /** "Title – Artist", as the song field shows it. */
  label: string;
  /** Put in the artist field when the song is picked: the picked artist when the song credits
   * them, else its first credited artist. */
  artist: string | null;
}

interface Text {
  artist: string;
  song: string;
  artistPlaceholder: string;
  songPlaceholder: string;
  clearArtist: string;
  clearSong: string;
  clearBoth: string;
}

/** An artist field and a song field: picking an artist offers only its songs, picking a song
 * fills in its artist, and each clears on its own or both together. */
export function FocusPicker({
  artist,
  song,
  artists,
  songs,
  songArtists,
  href,
  text,
}: {
  artist: string | null;
  song: string | null;
  artists: string[];
  /** The songs to offer: only the picked artist's once one is picked. Matched on the server,
   * where the name folding lives, so the client needs no folding tables. */
  songs: SongOption[];
  /** The names in `artists` credited on the picked song, so picking one of them keeps it. */
  songArtists: string[];
  /** The page's address with its filters, without an artist or song. */
  href: string;
  text: Text;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [typed, setTyped] = useState({ artist: artist ?? "", song: song ?? "" });
  const [shown, setShown] = useState({ artist, song });
  if (shown.artist !== artist || shown.song !== song) {
    setShown({ artist, song });
    setTyped({ artist: artist ?? "", song: song ?? "" });
  }
  const songLabels = useMemo(() => songs.map((option) => option.label), [songs]);

  const open = (picked: { artist?: string | null; song?: string | null }) =>
    startTransition(() => {
      const search = new URLSearchParams();
      if (picked.artist) search.set("artist", picked.artist);
      if (picked.song) search.set("song", picked.song);
      const query = search.toString();
      router.push(query ? `${href}${href.includes("?") ? "&" : "?"}${query}` : href, {
        scroll: false,
      });
    });
  const chooseArtist = (value: string, picked: boolean) => {
    setTyped((now) => ({ ...now, artist: value }));
    if (!picked) return;
    const found = named(artists, (name) => name, value);
    if (!found || found === artist) return;
    open({ artist: found, song: songArtists.includes(found) ? song : null });
  };
  const chooseSong = (value: string, picked: boolean) => {
    setTyped((now) => ({ ...now, song: value }));
    if (!picked) return;
    const found = named(songs, (option) => option.label, value);
    if (!found || found.label === song) return;
    open({ artist: found.artist ?? artist, song: found.label });
  };

  return (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-2 text-sm" aria-busy={pending}>
      <NameInput
        id="stats-artist"
        label={text.artist}
        placeholder={text.artistPlaceholder}
        value={typed.artist}
        options={artists}
        onChange={chooseArtist}
        onEnter={() => typed.artist.trim() && open({ artist: typed.artist.trim() })}
        clear={text.clearArtist}
        onClear={() => {
          setTyped((now) => ({ ...now, artist: "" }));
          if (artist) open({ song });
        }}
      />
      <NameInput
        id="stats-song"
        label={text.song}
        placeholder={text.songPlaceholder}
        value={typed.song}
        options={songLabels}
        onChange={chooseSong}
        onEnter={() => typed.song.trim() && open({ artist, song: typed.song.trim() })}
        clear={text.clearSong}
        onClear={() => {
          setTyped((now) => ({ ...now, song: "" }));
          if (song) open({ artist });
        }}
        wide
      />
      {artist && song && (
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          onClick={() => {
            setTyped({ artist: "", song: "" });
            open({});
          }}
        >
          <X aria-hidden />
          {text.clearBoth}
        </Button>
      )}
    </div>
  );
}

/** The option a picked or pasted value names, ignoring case and surrounding space. Enter sends
 * anything else to the server, which also matches it however it is accented or punctuated. */
function named<T>(options: T[], nameOf: (option: T) => string, value: string): T | undefined {
  const wanted = value.trim().toLocaleLowerCase();
  return (
    options.find((option) => nameOf(option) === value) ??
    options.find((option) => nameOf(option).toLocaleLowerCase() === wanted)
  );
}

/** A text field suggesting names from a list, with a button to empty it. */
function NameInput({
  id,
  label,
  placeholder,
  value,
  options,
  onChange,
  onEnter,
  clear,
  onClear,
  wide = false,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  options: string[];
  /** `picked` when the value came whole, from the list or a paste, not a typed letter. */
  onChange: (value: string, picked: boolean) => void;
  onEnter: () => void;
  clear: string;
  onClear: () => void;
  wide?: boolean;
}) {
  // Thousands of names: their options stay out of the page's markup until the field is used.
  const [used, setUsed] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  // A field focused before hydration missed its focus event.
  useEffect(() => {
    if (document.activeElement === field.current) setUsed(true);
  }, []);
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-muted-foreground">
        {label}
      </label>
      <div className="relative">
        <Input
          ref={field}
          id={id}
          list={`${id}-options`}
          onFocus={() => setUsed(true)}
          value={value}
          onChange={(event) => {
            const input = event.nativeEvent;
            // Typed letters and deletions are InputEvents; a list pick isn't one in Firefox
            // and is replacement text in Chrome, so anything else came whole.
            const typed =
              input instanceof InputEvent &&
              (input.inputType.startsWith("insertText") || input.inputType.startsWith("delete"));
            onChange(event.target.value, !typed);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") onEnter();
          }}
          placeholder={placeholder}
          autoComplete="off"
          className={wide ? "w-96 max-w-full pr-8" : "w-64 max-w-full pr-8"}
        />
        {value && (
          <button
            type="button"
            aria-label={clear}
            title={clear}
            onClick={onClear}
            className="absolute inset-y-0 right-0 flex w-8 items-center justify-center text-muted-foreground hover:text-foreground"
          >
            <X aria-hidden className="size-4" />
          </button>
        )}
        <datalist id={`${id}-options`}>
          {used && options.map((option) => <option key={option} value={option} />)}
        </datalist>
      </div>
    </div>
  );
}
