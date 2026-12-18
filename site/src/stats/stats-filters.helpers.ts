import type { CountryFilter } from "@/countries/filter";
import { type CountryText, countrySummary } from "@/countries/names";
import { airDate } from "@/i18n/format";
import type { ScopeEpisode } from "@/stats/queries";

export function genrePickerView(options: string[], picked: string[]) {
  // Ticked ones first, so they can be seen and unticked without searching a long list.
  const offered = [...picked, ...options.filter((option) => !picked.includes(option))];
  return {
    hidden: options.length === 0 && picked.length === 0,
    offered: offered.map((genre) => ({ value: genre, label: genre })),
    cleared: picked.length > 0,
  };
}

export const countryPickerView = (filter: CountryFilter, t: CountryText) => ({
  summary: countrySummary(filter, t),
});

export function episodePickerView(picked: number[] | null, episodes: ScopeEpisode[]) {
  const ticked = new Set(picked);
  return {
    episodes: episodes.map((episode) => ({
      id: episode.id,
      ticked: ticked.has(episode.id),
      tickedKey: String(ticked.has(episode.id)),
      day: airDate(episode.airDate),
      title: episode.title,
    })),
  };
}
