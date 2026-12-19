import { describe, expect, it } from "vitest";
import { spinnerView } from "@/loading/spinner.helpers";

const t = (key: string) => key;

describe("spinnerView", () => {
  it("says what is under way, loading when not told, and nothing while idle", () => {
    expect(spinnerView({ active: true, label: "Saving" }, t).text).toBe("Saving");
    expect(spinnerView({ active: true }, t).text).toBe("loading");
    expect(spinnerView({ active: false, label: "Saving" }, t).text).toBe("");
  });
});
