import { type ChangeEvent, type KeyboardEvent, useState } from "react";
import { type Choice, choiceRows, offersSearch } from "@/shared/choice-list.helpers";

export function useChoiceList(options: Choice[], picked: readonly string[], search?: string) {
  const [text, setText] = useState("");
  return {
    text,
    searchable: offersSearch(search, options.length),
    rows: choiceRows(options, picked, text),
    changeText: (event: ChangeEvent<HTMLInputElement>) => setText(event.target.value),
    // Enter would submit the whole form; here it only narrows the list.
    keepEnter: (event: KeyboardEvent<HTMLInputElement>) =>
      event.key === "Enter" && event.preventDefault(),
  };
}
