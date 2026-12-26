import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { CountryPicker } from "@/countries/country-filter";
import { FilterField } from "@/shared/filter-field";
import { FilterPanel } from "@/shared/filter-panel";
import { FocusField } from "@/stats/focus-section";
import { ReleasedYears } from "@/stats/radio-filters.style";
import type { StatsData } from "@/stats/stats-data";
import {
  DateInput,
  EpisodePicker,
  GenrePicker,
  SearchInput,
  YearInput,
} from "@/stats/stats-filters";
import type { statsView } from "@/stats/stats-view.helpers";

/** The radio's stats filters, as the stats page and a show's Highlights tab both offer them;
 * `showField` is the stats page's show picker, which a show's own tab has no use for. */
export async function RadioFilters({
  view,
  data,
  showField,
}: {
  view: ReturnType<typeof statsView>;
  data: StatsData;
  showField?: ReactNode;
}) {
  const [t, tc] = await Promise.all([getTranslations(), getTranslations("countries")]);
  return (
    <FilterPanel>
      {/* The artist and song inputs have no name and navigate on their own, so the form carries
          their picks as hidden fields. */}
      {view.keptArtist && <input type="hidden" name="artist" value={view.keptArtist} />}
      {view.keptSong && <input type="hidden" name="song" value={view.keptSong} />}
      {view.keptArtistId && <input type="hidden" name="aid" value={view.keptArtistId} />}
      {view.keptRecording && <input type="hidden" name="recording" value={view.keptRecording} />}
      {showField}
      <FilterField id="stats-search" label={t("stats.search")} clear={view.searchClear}>
        <SearchInput value={data.query.search} placeholder={t("stats.searchPlaceholder")} />
      </FilterField>
      <FilterField id="stats-from" label={t("stats.from")} clear={view.fromClear}>
        <DateInput id="stats-from" name="from" value={data.query.from} />
      </FilterField>
      <FilterField id="stats-to" label={t("stats.to")} clear={view.toClear}>
        <DateInput id="stats-to" name="to" value={data.query.to} />
      </FilterField>
      {view.episodes && (
        <FilterField label={t("stats.episodes")} clear={view.episodes.clear}>
          <EpisodePicker
            picked={data.query.episodes}
            episodes={data.inRange}
            summary={view.episodes.summary}
          />
        </FilterField>
      )}
      {view.countries && (
        <FilterField label={t("stats.countries")} clear={view.countries.clear}>
          <CountryPicker filter={data.query} offered={view.countries.offered} t={tc} />
        </FilterField>
      )}
      <GenrePicker
        label={t("stats.genres")}
        options={view.genres.options}
        picked={data.query.genres}
        summary={view.genres.summary}
        search={t("stats.findGenre")}
        clear={view.genres.clear}
      />
      <FilterField label={t("stats.released")} clear={view.releasedClear}>
        <ReleasedYears>
          <YearInput
            name="rfrom"
            value={data.query.releasedFrom}
            placeholder={t("stats.releasedFrom")}
            label={t("stats.releasedFromLabel")}
          />
          <YearInput
            name="rto"
            value={data.query.releasedTo}
            placeholder={t("stats.releasedTo")}
            label={t("stats.releasedToLabel")}
          />
        </ReleasedYears>
      </FilterField>
      <FocusField
        query={data.query}
        href={view.focusHref}
        picked={view.named}
        songs={view.focusInput.songs}
        artists={view.focusInput.artists}
      />
    </FilterPanel>
  );
}
