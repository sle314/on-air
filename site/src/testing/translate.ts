import { createTranslator } from "next-intl";
import messages from "../../messages/en.json";

/** Stands in for a translator: the key and any values, so a test sees which text a view picks
 * and what it fills in. */
export const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;

/** Stands in for the country names: the code itself. */
export const tc = (key: string) => key;

/** The interface texts in English, for tests that check the words a reader sees. */
export const english = createTranslator({ locale: "en", messages });

/** The country names in English. */
export const englishCountries = createTranslator({
  locale: "en",
  messages,
  namespace: "countries",
});
