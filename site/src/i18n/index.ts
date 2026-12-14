import { en } from "./messages/en";
import type { Messages } from "./messages/types";

export type { Messages };

export const locale = "en";

export function getMessages(): Messages {
  return en;
}
