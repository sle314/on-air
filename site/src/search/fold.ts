import { FOLDS, WORD_RANGES } from "./unicode.generated";

function isWord(codePoint: number): boolean {
  let low = 0;
  let high = WORD_RANGES.length / 2 - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const first = WORD_RANGES[2 * middle] ?? 0;
    const last = WORD_RANGES[2 * middle + 1] ?? 0;
    if (codePoint < first) high = middle - 1;
    else if (codePoint > last) low = middle + 1;
    else return true;
  }
  return false;
}

/** The pipeline's name_key: folded to plain lower case, then reduced to its words, one space
 * apart. Searching with it finds names however they were accented, cased or punctuated. A
 * name without any words ("!!!") keeps its folded self, as the pipeline's does. */
export function nameKey(text: string): string {
  const words: string[] = [];
  let word = "";
  let whole = "";
  for (const character of text) {
    const codePoint = character.codePointAt(0) ?? 0;
    for (const folded of FOLDS[codePoint] ?? character) {
      whole += folded;
      if (isWord(folded.codePointAt(0) ?? 0)) {
        word += folded;
      } else if (word) {
        words.push(word);
        word = "";
      }
    }
  }
  if (word) words.push(word);
  return words.length > 0 ? words.join(" ") : whole.split(/\s+/u).filter(Boolean).join(" ");
}
