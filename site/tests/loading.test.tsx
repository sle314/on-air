import { readFileSync } from "node:fs";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LoadingPage } from "@/components/loading-page";
import { SkeletonGrid } from "@/components/skeleton-grid";
import { Spinner } from "@/components/spinner";
import messages from "../messages/en.json";

const render = (node: ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages}>
      {node}
    </NextIntlClientProvider>,
  );

const blocks = (html: string) => html.match(/data-slot="skeleton"/g)?.length ?? 0;

describe("SkeletonGrid", () => {
  it("renders rows × cols blocks", () => {
    expect(blocks(renderToStaticMarkup(<SkeletonGrid rows={2} cols={4} />))).toBe(8);
    expect(blocks(renderToStaticMarkup(<SkeletonGrid />))).toBe(1);
  });

  it("shapes blocks as tiles or lines", () => {
    expect(renderToStaticMarkup(<SkeletonGrid variant="tile" />)).toContain("aspect-square");
    expect(renderToStaticMarkup(<SkeletonGrid variant="line" />)).toContain("h-5");
  });

  it("lays out cols columns, at most two on narrow screens", () => {
    const html = renderToStaticMarkup(<SkeletonGrid rows={2} cols={4} />);
    expect(html).toContain('style="--cols:4;--cols-narrow:2"');
    expect(html).toContain("grid-cols-[repeat(var(--cols-narrow),minmax(0,1fr))]");
    expect(html).toContain("sm:grid-cols-[repeat(var(--cols),minmax(0,1fr))]");
    expect(renderToStaticMarkup(<SkeletonGrid cols={1} />)).toContain("--cols-narrow:1");
  });

  it("is hidden from screen readers", () => {
    const html = renderToStaticMarkup(<SkeletonGrid rows={1} cols={3} />);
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
  it("spins with an accessible label", () => {
    const html = render(<Spinner label="Searching…" />);
    expect(html).toContain("animate-spin");
    expect(html).toContain("Searching…");
    expect(render(<Spinner />)).toContain("Loading…");
  });

  it("stays mounted but silent and still while inactive", () => {
    const html = render(<Spinner active={false} label="Searching…" />);
    expect(html).toMatch(/^<output/);
    expect(html).not.toContain("animate-spin");
    expect(html).not.toContain("Searching…");
  });
});

describe("shimmer", () => {
  it("stops moving for people who prefer reduced motion", () => {
    const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\) {\s*\.skeleton {\s*animation: none;\s*background-image: none;\s*}/,
    );
  });
});
