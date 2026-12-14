import type { Messages } from "./types";

const plural = new Intl.PluralRules("en");

function count(n: number, one: string, other: string): string {
  return `${n.toLocaleString("en")} ${plural.select(n) === "one" ? one : other}`;
}

export const en: Messages = {
  site: {
    name: "Playlist archive",
    description: "Which songs radio shows played, and when.",
  },
  theme: {
    toggle: "Change theme",
    system: "System theme",
    light: "Light theme",
    dark: "Dark theme",
  },
  status: {
    loading: "Loading…",
  },
  notFound: {
    title: "Not found",
    body: "There is nothing at this address.",
    home: "Back to all shows",
  },
  error: {
    title: "Something went wrong",
    body: "The page could not be loaded. Try again in a moment.",
    retry: "Try again",
  },
  home: {
    title: "Shows",
    empty: "No shows yet.",
  },
  units: {
    episodes: (n) => count(n, "episode", "episodes"),
    plays: (n) => count(n, "play", "plays"),
  },
};
