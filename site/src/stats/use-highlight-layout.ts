import { type ReactNode, useId } from "react";
import { glanceView } from "@/stats/highlight-layout.helpers";

export function useCard() {
  return { heading: useId() };
}

export function useGlance(beside: ReactNode[] | ReactNode) {
  return { heading: useId(), ...glanceView(beside) };
}
