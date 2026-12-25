import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AddressFilters, AddressPicker, AddressPickers } from "@/live/address-picker";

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
});

describe("AddressFilters", () => {
  it("shows each picker's choice from the address, around results not busy at first", () => {
    const html = renderToStaticMarkup(
      <AddressFilters
        pickers={[
          { param: "band", label: "Band", options },
          { param: "city", label: "Town", allText: "Every town", options },
        ]}
      >
        {SHOWN}
      </AddressFilters>,
    );
    expect(html).toContain('id="pick-band"');
    expect(html).toContain('<option value="" selected="">Every town</option>');
    expect(html.match(/selected=""/g)).toHaveLength(2);
    expect(html).toContain(
      `<div aria-busy="false" class="space-y-4 transition-opacity">${SHOWN}</div>`,
    );
  });

  it("leaves out the panel when there is nothing to pick", () => {
    const html = renderToStaticMarkup(<AddressFilters pickers={[]}>{SHOWN}</AddressFilters>);
    expect(html).not.toContain("<select");
    expect(html).not.toContain("rounded-xl");
    expect(html).toContain(SHOWN);
  });
});

describe("AddressPickers", () => {
  const toggle = {
    param: "setlist",
    value: "known",
    askText: "Ask",
    clearText: "Clear",
    offered: true,
  };

  it("links each filter a link turns on, and off once the address has it", () => {
    const off = renderToStaticMarkup(<AddressPickers pickers={[]} toggles={[toggle]} />);
    expect(off).toContain('href="/me?band=1&amp;setlist=known"');
    expect(off).toContain(">Ask</a>");
    const on = renderToStaticMarkup(
      <AddressPickers
        pickers={[]}
        toggles={[toggle, { ...toggle, param: "band", value: "1", clearText: "Every band" }]}
      />,
    );
    expect(on).toContain(">Ask</a>");
    expect(on).toContain('href="/me"');
    expect(on).toContain(">Every band</a>");
  });

  it("leaves out a filter that would keep every row or none", () => {
    const html = renderToStaticMarkup(
      <AddressPickers pickers={[]} toggles={[{ ...toggle, offered: false }]} />,
    );
    expect(html).not.toContain("Ask");
  });
});
