import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MoreList } from "@/shared/more-list";

const entries = (count: number) =>
  Array.from({ length: count }, (_, index) => `entry ${index + 1}`).map((text) => (
    <li key={text}>{text}</li>
  ));

describe("MoreList", () => {
  it("shows the first entries and a button for the rest", () => {
    const html = renderToStaticMarkup(
      <MoreList items={entries(12)} more="Show more" less="Show less" />,
    );
    expect(html.match(/<li>/g)).toHaveLength(5);
    expect(html).toContain("entry 5");
    expect(html).not.toContain("entry 6");
    expect(html).toContain("Show more");
    expect(html).not.toContain("Show less");
  });

  it("has no button when every entry already shows", () => {
    const html = renderToStaticMarkup(
      <MoreList items={entries(5)} more="Show more" less="Show less" />,
    );
    expect(html.match(/<li>/g)).toHaveLength(5);
    expect(html).not.toContain("Show more");
  });
});
