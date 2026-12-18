import type { Translate } from "@/i18n/index";
import { LETTERS, type Letter, pageNumbers } from "@/list/table";

/** The table messages the controls need, from whichever translator the page has. */
export type TableText = Translate<"all" | "other" | "previous" | "next" | "page">;

export const choicesView = <Value extends string>(
  current: Value,
  choices: { value: Value; text: string; href: string }[],
) => ({
  choices: choices.map((choice) => ({ ...choice, current: choice.value === current })),
});

export function letterBarView(
  current: Letter | null,
  available: Letter[],
  hrefFor: (letter: Letter | null) => string,
  t: TableText,
) {
  return {
    all: { href: hrefFor(null), current: current === null, text: t("all") },
    letters: LETTERS.map((letter) =>
      available.includes(letter)
        ? {
            letter,
            linked: true as const,
            href: hrefFor(letter),
            current: letter === current,
            text: letter.toUpperCase(),
            label: letter === "#" ? t("other") : undefined,
          }
        : { letter, linked: false as const, text: letter.toUpperCase() },
    ),
  };
}

export function paginationView(
  page: number,
  pages: number,
  hrefFor: (page: number) => string,
  t: TableText,
) {
  return {
    hidden: pages <= 1,
    previous: { href: page > 1 ? hrefFor(page - 1) : null, text: t("previous") },
    next: { href: page < pages ? hrefFor(page + 1) : null, text: t("next") },
    numbers: pageNumbers(page, pages).map((number, index) =>
      number === "gap"
        ? { gap: true as const, key: `gap-${index}` }
        : {
            gap: false as const,
            key: String(number),
            href: hrefFor(number),
            current: number === page,
            text: String(number),
            label: t("page", { page: number }),
          },
    ),
  };
}
