import type { ReactNode } from "react";
import type { Letter } from "@/list/table";
import {
  choicesView,
  letterBarView,
  paginationView,
  type TableText,
} from "@/list/table-controls.helpers";
import {
  ChoiceNav,
  ControlLabel,
  LetterNav,
  MissingLetter,
  NextArrow,
  PageGap,
  PageNav,
  PillLink,
  PreviousArrow,
  StepLink,
  StepText,
  StepUnavailable,
} from "@/list/table-controls.style";

/** Links that switch between views, marking the current one. */
export function Choices<Value extends string>({
  label,
  current,
  choices,
  end,
}: {
  label: string;
  current: Value;
  choices: { value: Value; text: string; href: string }[];
  /** Pushed to the far end of the row it shares. */
  end?: boolean;
}) {
  const view = choicesView(current, choices);
  return (
    <ChoiceNav label={label} end={end}>
      <ControlLabel>{label}</ControlLabel>
      {view.choices.map((choice) => (
        <ChoiceLink
          key={choice.value}
          href={choice.href}
          current={choice.current}
          text={choice.text}
        />
      ))}
    </ChoiceNav>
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
  const view = letterBarView(current, available, hrefFor, t);
  return (
    <LetterNav label={label}>
      <ControlLabel>{label}</ControlLabel>
      <ChoiceLink href={view.all.href} current={view.all.current} text={view.all.text} />
      {view.letters.map((letter) =>
        letter.linked ? (
          <ChoiceLink
            key={letter.letter}
            href={letter.href}
            current={letter.current}
            text={letter.text}
            label={letter.label}
          />
        ) : (
          <MissingLetter key={letter.letter}>{letter.text}</MissingLetter>
        ),
      )}
    </LetterNav>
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
  const view = paginationView(page, pages, hrefFor, t);
  if (view.hidden) return null;
  return (
    <PageNav label={label}>
      <Step
        href={view.previous.href}
        rel="prev"
        text={view.previous.text}
        scroll={scroll}
        before={<PreviousArrow />}
      />
      {view.numbers.map((number) =>
        number.gap ? (
          <PageGap key={number.key} />
        ) : (
          <ChoiceLink
            key={number.key}
            href={number.href}
            current={number.current}
            text={number.text}
            label={number.label}
            scroll={scroll}
          />
        ),
      )}
      <Step
        href={view.next.href}
        rel="next"
        text={view.next.text}
        scroll={scroll}
        after={<NextArrow />}
      />
    </PageNav>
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
    <PillLink
      href={href}
      scroll={scroll}
      aria-current={current ? "page" : undefined}
      aria-label={label}
      current={current}
    >
      {text}
    </PillLink>
  );
}

// On a phone the steps show only an arrow, so every page number fits on one line.
function Step({
  href,
  rel,
  text,
  scroll,
  before,
  after,
}: {
  href: string | null;
  rel: "prev" | "next";
  text: string;
  scroll: boolean;
  before?: ReactNode;
  after?: ReactNode;
}) {
  const content = (
    <>
      {before}
      <StepText>{text}</StepText>
      {after}
    </>
  );
  return href ? (
    <StepLink href={href} rel={rel} scroll={scroll}>
      {content}
    </StepLink>
  ) : (
    <StepUnavailable>{content}</StepUnavailable>
  );
}
