import { describe, expect, it } from "vitest";
import { dateRangeFormView } from "@/list/date-range-form.helpers";

describe("dateRangeFormView", () => {
  it("keys the kept fields and both dates by their values", () => {
    const view = dateRangeFormView([{ name: "sort", value: "name" }], {
      from: "2026-01-01",
      to: null,
    });
    expect(view).toEqual({
      kept: [{ name: "sort", value: "name", key: "sort=name" }],
      from: { value: "2026-01-01", key: "from-2026-01-01" },
      to: { value: "", key: "to-null" },
    });
  });
});
