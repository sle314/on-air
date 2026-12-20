"use client";

import { ARTIST_FIELD_ID, type SongOption } from "@/stats/focus-picker.helpers";
import {
  ClearBothButton,
  ClearFieldButton,
  FocusPickerBox,
  NameField,
  NameFieldBox,
  NameInputBox,
  NameLabel,
} from "@/stats/focus-picker.style";
import { useFocusPicker, useNameInput } from "@/stats/use-focus-picker";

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
  const {
    pending,
    typed,
    songLabels,
    bothPicked,
    chooseArtist,
    chooseSong,
    enterArtist,
    enterSong,
    clearArtist,
    clearSong,
    clearBoth,
  } = useFocusPicker({ artist, song, artists, songs, songArtists }, href);

  return (
    <FocusPickerBox busy={pending}>
      <NameInput
        id={ARTIST_FIELD_ID}
        label={text.artist}
        placeholder={text.artistPlaceholder}
        value={typed.artist}
        options={artists}
        onChange={chooseArtist}
        onEnter={enterArtist}
        clear={text.clearArtist}
        onClear={clearArtist}
      />
      <NameInput
        id="stats-song"
        label={text.song}
        placeholder={text.songPlaceholder}
        value={typed.song}
        options={songLabels}
        onChange={chooseSong}
        onEnter={enterSong}
        clear={text.clearSong}
        onClear={clearSong}
        forSongs
      />
      {bothPicked && <ClearBothButton onClick={clearBoth}>{text.clearBoth}</ClearBothButton>}
    </FocusPickerBox>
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
  forSongs = false,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  options: string[];
  /** `picked` when the value came whole, from the list or a paste, not a typed letter. */
  onChange: (value: string, picked: boolean) => boolean;
  onEnter: () => boolean;
  clear: string;
  onClear: () => void;
  forSongs?: boolean;
}) {
  const {
    fieldRef,
    optionsId,
    offered,
    markUsed,
    change,
    keyDown,
    clear: clearField,
  } = useNameInput(id, value, options, onChange, onEnter, onClear);
  return (
    <NameInputBox>
      <NameLabel htmlFor={id}>{label}</NameLabel>
      <NameFieldBox>
        <NameField
          ref={fieldRef}
          id={id}
          list={optionsId}
          onFocus={markUsed}
          value={value}
          onChange={change}
          onKeyDown={keyDown}
          placeholder={placeholder}
          autoComplete="off"
          forSongs={forSongs}
        />
        {value && <ClearFieldButton label={clear} onClick={clearField} />}
        <datalist id={optionsId}>
          {offered.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
      </NameFieldBox>
    </NameInputBox>
  );
}
