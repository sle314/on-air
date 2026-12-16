import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { nameKey } from "@/search/fold";

const cases: { text: string; key: string }[] = JSON.parse(
  readFileSync(
    new URL("../../../pipeline/tests/fixtures/fold_cases.json", import.meta.url),
    "utf8",
  ),
);

describe("nameKey", () => {
  it.each(cases)("folds $text as the pipeline does", ({ text, key }) => {
    expect(nameKey(text)).toBe(key);
  });

  it("leaves lone surrogates and empty input without words", () => {
    expect(nameKey("")).toBe("");
    expect(nameKey("\uD800 a")).toBe("a");
  });
});
