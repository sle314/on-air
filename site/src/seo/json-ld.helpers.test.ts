import { describe, expect, it } from "vitest";
import { scriptJson } from "@/seo/json-ld.helpers";

describe("scriptJson", () => {
  it("escapes every < and reads back the same", () => {
    const data = { name: "</script><!-- a < b" };
    const json = scriptJson(data);
    expect(json).not.toContain("<");
    expect(JSON.parse(json)).toEqual(data);
  });
});
