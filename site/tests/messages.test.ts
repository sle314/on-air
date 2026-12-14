import { describe, expect, it } from "vitest";
import { getMessages } from "@/i18n";

describe("messages", () => {
  const messages = getMessages();

  it("pluralises counts", () => {
    expect(messages.units.episodes(1)).toBe("1 episode");
    expect(messages.units.episodes(456)).toBe("456 episodes");
    expect(messages.units.plays(1200)).toBe("1,200 plays");
  });
});
