import { RowErrorText } from "@/marks/row-error.style";

/** Under a row's mark, star or removal button: why a press didn't go through. */
export function RowError({ children }: { children: string }) {
  return <RowErrorText>{children}</RowErrorText>;
}
