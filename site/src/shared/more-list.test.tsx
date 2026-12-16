import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MoreList } from "@/shared/more-list";

const entries = (count: number) =>
  Array.from({ length: count }, (_, index) => `entry ${index + 1}`).map((text) => (
    <li key={text}>{text}</li>
  ));

describe("MoreList", () => {
  it("shows the first entries and a button for the rest", () => {
    const html = renderToStaticMarkup(<MoreList items={entries(14)} more="Show more" />);
    expect(html.match(/<li>/g)).toHaveLength(10);
    expect(html).toContain("entry 10");
    expect(html).not.toContain("entry 11");
    expect(html).toContain("Show more");
  });

  it("has no button when every entry already shows", () => {
    const html = renderToStaticMarkup(<MoreList items={entries(10)} more="Show more" />);
    expect(html.match(/<li>/g)).toHaveLength(10);
    expect(html).not.toContain("Show more");
  });
});
