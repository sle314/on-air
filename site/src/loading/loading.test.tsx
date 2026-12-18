import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";
import { Spinner } from "@/loading/spinner";
import messages from "../../messages/en.json";

const render = (node: ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages}>
      {node}
    </NextIntlClientProvider>,
  );

const blocks = (html: string) => html.match(/data-slot="skeleton"/g)?.length ?? 0;

describe("SkeletonGrid", () => {
  it("renders rows × cols blocks, hidden from screen readers", () => {
    const html = renderToStaticMarkup(<SkeletonGrid rows={2} cols={4} />);
    expect(blocks(html)).toBe(8);
    expect(blocks(renderToStaticMarkup(<SkeletonGrid />))).toBe(1);
    expect(html).toMatch(/^<div aria-hidden="true"/);
    expect(html).not.toContain("Loading…");
  });
});

describe("LoadingPage", () => {
  it("says it is loading once, however many skeletons it holds", () => {
    const html = render(
      <LoadingPage>
        <SkeletonGrid cols={4} />
        <SkeletonGrid rows={8} variant="line" />
      </LoadingPage>,
    );
    expect(html.match(/<output/g)).toHaveLength(1);
    expect(html.match(/Loading…/g)).toHaveLength(1);
    expect(blocks(html)).toBe(12);
  });
});

describe("Spinner", () => {
  it("shows a hidden icon and says its label while active, and stays mounted but silent while not", () => {
    const html = render(<Spinner label="Searching…" />);
    expect(html).toMatch(/^<output/);
    expect(html.match(/<svg[^>]*aria-hidden="true"/g)).toHaveLength(1);
    expect(html).toContain("Searching…");
    expect(render(<Spinner />)).toContain("Loading…");
    const inactive = render(<Spinner active={false} label="Searching…" />);
    expect(inactive).toMatch(/^<output/);
    expect(inactive).not.toContain("<svg");
    expect(inactive).not.toContain("Searching…");
  });
});
