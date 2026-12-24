import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AddressFilters, AddressPicker } from "@/live/address-picker";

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

  it("links the filter a link turns on, and off once the address has it", () => {
    const toggle = {
      param: "setlist",
      value: "known",
      askText: "Ask",
      clearText: "Clear",
      offered: true,
    };
    const off = renderToStaticMarkup(<AddressFilters pickers={[]} toggle={toggle} />);
    expect(off).toContain('href="/me?band=1&amp;setlist=known"');
    expect(off).toContain(">Ask</a>");
    const on = renderToStaticMarkup(
      <AddressFilters pickers={[]} toggle={{ ...toggle, param: "band", value: "1" }} />,
    );
    expect(on).toContain('href="/me"');
    expect(on).toContain(">Clear</a>");
  });

  it("leaves out the picker line when there is nothing to pick", () => {
    const html = renderToStaticMarkup(<AddressFilters pickers={[]}>{SHOWN}</AddressFilters>);
    expect(html).not.toContain("<select");
    expect(html).not.toContain('class="space-y-2"');
    expect(html).toContain(SHOWN);
    const idle = renderToStaticMarkup(
      <AddressFilters
        pickers={[]}
        toggle={{
          param: "setlist",
          value: "known",
          askText: "Ask",
          clearText: "Clear",
          offered: false,
        }}
      >
        {SHOWN}
      </AddressFilters>,
    );
    expect(idle).not.toContain('class="space-y-2"');
    expect(idle).not.toContain("Ask");
  });
});
