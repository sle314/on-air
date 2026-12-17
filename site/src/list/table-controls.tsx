import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Translate } from "@/i18n/index";
import { LETTERS, type Letter, pageNumbers } from "@/list/table";
import { cn } from "@/shared/utils";

/** The table messages the controls need, from whichever translator the page has. */
export type TableText = Translate<"all" | "other" | "previous" | "next" | "page">;

const PILL = "min-w-8 rounded-md px-2 py-1 text-center text-sm";
const CURRENT = "bg-secondary font-medium text-secondary-foreground";
const OTHER = "text-muted-foreground hover:bg-muted hover:text-foreground";

/** Links that switch between views, marking the current one. */
export function Choices<Value extends string>({
  label,
  current,
  choices,
  className,
}: {
  label: string;
  current: Value;
  choices: { value: Value; text: string; href: string }[];
  className?: string;
}) {
  return (
    <nav aria-label={label} className={cn("flex flex-wrap items-center gap-1", className)}>
      <span className="mr-1 text-sm text-muted-foreground">{label}</span>
      {choices.map((choice) => (
        <ChoiceLink
          key={choice.value}
          href={choice.href}
          current={choice.value === current}
          text={choice.text}
        />
      ))}
    </nav>
  );
}

/** A–Z and `#`, linking only the letters that have rows. */
export function LetterBar({
  label,
  current,
  available,
  hrefFor,
  t,
}: {
  label: string;
  t: TableText;
  current: Letter | null;
  available: Letter[];
  hrefFor: (letter: Letter | null) => string;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-0.5">
      <span className="mr-1 text-sm text-muted-foreground">{label}</span>
      <ChoiceLink href={hrefFor(null)} current={current === null} text={t("all")} />
      {LETTERS.map((letter) =>
        available.includes(letter) ? (
          <ChoiceLink
            key={letter}
            href={hrefFor(letter)}
            current={letter === current}
            text={letter.toUpperCase()}
            label={letter === "#" ? t("other") : undefined}
          />
        ) : (
          <span key={letter} className={cn(PILL, "text-muted-foreground/40")} aria-hidden="true">
            {letter.toUpperCase()}
          </span>
        ),
      )}
    </nav>
  );
}

export function Pagination({
  label,
  page,
  pages,
  hrefFor,
  t,
  scroll = true,
}: {
  label: string;
  page: number;
  pages: number;
  hrefFor: (page: number) => string;
  t: TableText;
  /** Off where paging one list among several shouldn't jump to the top of the page. */
  scroll?: boolean;
}) {
  if (pages <= 1) return null;
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-1">
      <Step
        href={page > 1 ? hrefFor(page - 1) : null}
        rel="prev"
        text={t("previous")}
        scroll={scroll}
      >
        <ChevronLeft aria-hidden="true" className="size-4 sm:hidden" />
      </Step>
      {pageNumbers(page, pages).map((number, index) =>
        number === "gap" ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: a gap has no identity but its place
          <span key={`gap-${index}`} className={cn(PILL, "text-muted-foreground")}>
            …
          </span>
        ) : (
          <ChoiceLink
            key={number}
            href={hrefFor(number)}
            current={number === page}
            text={String(number)}
            label={t("page", { page: number })}
            scroll={scroll}
          />
        ),
      )}
      <Step
        href={page < pages ? hrefFor(page + 1) : null}
        rel="next"
        text={t("next")}
        scroll={scroll}
      >
        <ChevronRight aria-hidden="true" className="size-4 sm:hidden" />
      </Step>
    </nav>
  );
}

function ChoiceLink({
  href,
  current,
  text,
  label,
  scroll = true,
}: {
  href: string;
  current: boolean;
  text: string;
  label?: string;
  scroll?: boolean;
}) {
  return (
    <Link
      href={href}
      scroll={scroll}
      aria-current={current ? "page" : undefined}
      aria-label={label}
      className={cn(PILL, current ? CURRENT : OTHER)}
    >
      {text}
    </Link>
  );
}

// On a phone the steps show only an arrow, so every page number fits on one line.
function Step({
  href,
  rel,
  text,
  scroll,
  children,
}: {
  href: string | null;
  rel: "prev" | "next";
  text: string;
  scroll: boolean;
  children: ReactNode;
}) {
  const content = (
    <>
      {rel === "prev" && children}
      <span className="max-sm:sr-only">{text}</span>
      {rel === "next" && children}
    </>
  );
  const shape = "inline-flex items-center";
  return href ? (
    <Link href={href} rel={rel} scroll={scroll} className={cn(PILL, shape, OTHER)}>
      {content}
    </Link>
  ) : (
    <span className={cn(PILL, shape, "text-muted-foreground/40")}>{content}</span>
  );
}
