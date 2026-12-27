import { describe, expect, it } from "vitest";
import { setlistToggle } from "@/live/concert-filters.helpers";
import { concertPickersView } from "@/live/concert-pickers.helpers";
import { t } from "@/testing/translate";

const setlist = setlistToggle({ known: 1, concerts: 2 }, t);

describe("concertPickersView", () => {
  it("offers the went-to filter after the page's own, to a signed-in visitor only", () => {
    expect(concertPickersView(setlist, true, {}, t).toggles.map((choice) => choice.param)).toEqual([
      "setlist",
      "went",
    ]);
    expect(concertPickersView(setlist, false, {}, t).toggles).toEqual([setlist]);
    expect(concertPickersView(null, true, {}, t).toggles).toMatchObject([
      { param: "went", value: "1", label: "live.wentOnly", offered: true },
    ]);
  });

  it("offers no went-to filter on a list of the visitor's own concerts", () => {
    const own = concertPickersView(setlist, true, { went: "1" }, t, true);
    expect(own.toggles).toEqual([setlist]);
    expect(own.followsMarks).toBe(false);
  });

  it("follows the visitor's marks only while the list keeps to them", () => {
    expect(concertPickersView(null, true, { went: "1" }, t).followsMarks).toBe(true);
    expect(concertPickersView(null, true, {}, t).followsMarks).toBe(false);
    expect(concertPickersView(null, false, { went: "1" }, t).followsMarks).toBe(false);
  });
});
