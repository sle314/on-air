import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AddressPicker } from "@/live/address-picker";

vi.mock("next/navigation", () => ({
  useRouter: () => ({}),
  usePathname: () => "/me",
  useSearchParams: () => new URLSearchParams("band=1"),
}));

const SHOWN = "what the choice shows";

const options = [
  { value: "1", text: "First" },
  { value: "2", text: "Second" },
];

describe("AddressPicker", () => {
  it("offers every choice first when given its text", () => {
    const html = renderToStaticMarkup(
      <AddressPicker param="band" label="Band" allText="Every band" options={options} />,
    );
    expect(html).toContain('<option value="">Every band</option>');
    expect(html).toContain('<option value="1" selected="">First</option>');
    expect(html.indexOf('value=""')).toBeLessThan(html.indexOf('value="1"'));
    expect(html).not.toContain("aria-busy");
  });

  it("shows the choice the server settled on over the address, with no every choice", () => {
    const html = renderToStaticMarkup(
      <AddressPicker param="band" label="Band" picked="2" options={options} />,
    );
    expect(html).not.toContain('value=""');
    expect(html).toContain('<option value="2" selected="">Second</option>');
  });

  it("renders what the choice shows inside a results region, not busy at first", () => {
    const html = renderToStaticMarkup(
      <AddressPicker param="band" label="Band" options={options}>
        <p>{SHOWN}</p>
      </AddressPicker>,
    );
    expect(html).toMatch(/aria-busy="false"[^>]*><p>what the choice shows<\/p>/);
  });
});
