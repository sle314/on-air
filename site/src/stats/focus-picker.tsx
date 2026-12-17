"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { nameKey } from "@/search/fold";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

export interface SongOption {
  /** "Title – Artist", as the song field shows it. */
  label: string;
  /** The names of its credited artists, the first one put in the artist field. */
  artists: string[];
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
  href,
  text,
}: {
  artist: string | null;
  song: string | null;
  artists: string[];
  songs: SongOption[];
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
  const artistKey = artist ? nameKey(artist) : "";
  const offeredSongs = artistKey
    ? songs.filter((option) => option.artists.some((name) => nameKey(name) === artistKey))
    : songs;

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
  const songCredits = (label: string | null) =>
    songs.find((option) => option.label === label)?.artists ?? [];

  const chooseArtist = (value: string, picked: boolean) => {
    setTyped((now) => ({ ...now, artist: value }));
    if (!picked) return;
    const found = artists.find((name) => nameKey(name) === nameKey(value));
    if (!found || found === artist) return;
    const keepSong = songCredits(song).some((name) => nameKey(name) === nameKey(found));
    open({ artist: found, song: keepSong ? song : null });
  };
  const chooseSong = (value: string, picked: boolean) => {
    setTyped((now) => ({ ...now, song: value }));
    if (!picked) return;
    const found = offeredSongs.find((option) => nameKey(option.label) === nameKey(value));
    if (!found || found.label === song) return;
    open({ artist: found.artists[0] ?? artist, song: found.label });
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
        options={offeredSongs.map((option) => option.label)}
        onChange={chooseSong}
        onEnter={() => typed.song.trim() && open({ artist, song: typed.song.trim() })}
        clear={text.clearSong}
        onClear={() => {
          setTyped((now) => ({ ...now, song: "" }));
          if (song) open({ artist });
        }}
        wide
      />
      {(artist || song) && (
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
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-muted-foreground">
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          list={`${id}-options`}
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
          {options.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
      </div>
    </div>
  );
}
