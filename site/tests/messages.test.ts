import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import messages from "../messages/en.json";

describe("messages", () => {
  const t = createTranslator({ locale: "en", messages });

  it("pluralises counts", () => {
    expect(t("units.episodes", { count: 1 })).toBe("1 episode");
    expect(t("units.episodes", { count: 456 })).toBe("456 episodes");
    expect(t("units.plays", { count: 1200 })).toBe("1,200 plays");
  });

  it("fills in values", () => {
    expect(t("show.progress", { analysed: 5, listed: 6 })).toBe("5 of 6 episodes analysed");
    expect(t("episode.incompleteBody", { failed: 1, clips: 120 })).toBe(
      "1 clip of 120 could not be checked, so some songs may be missing.",
    );
  });
});
