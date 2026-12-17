import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FocusPicker } from "@/stats/focus-picker";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

const text = {
  artist: "Artist",
  song: "Song",
  artistPlaceholder: "Any artist",
  songPlaceholder: "Any song",
  clearArtist: "Clear artist",
  clearSong: "Clear song",
  clearBoth: "Clear both",
};

describe("FocusPicker", () => {
  it("offers no names until a field is used", () => {
    const html = renderToStaticMarkup(
      <FocusPicker
        artist={null}
        song={null}
        artists={["Azra", "Queen"]}
        songs={[{ label: "Balkan – Azra", artist: "Azra" }]}
        songArtists={[]}
        href="/stats/highlights?show=sample-show"
        text={text}
      />,
    );
    expect(html).toContain('<datalist id="stats-artist-options"></datalist>');
    expect(html).toContain('<datalist id="stats-song-options"></datalist>');
    expect(html).not.toContain("<option");
  });
});
