"use client";

import { Spinner } from "@/loading/spinner";
import { MAX_QUERY } from "@/search/search";
import {
  SearchForm,
  SearchIcon,
  SearchInput,
  SearchRegion,
  SearchSpinnerSlot,
} from "@/search/search-box.style";
import { useSearchBox } from "@/search/use-search-box";

export function SearchBox({
  label,
  searching,
  wide = false,
}: {
  label: string;
  searching: string;
  wide?: boolean;
}) {
  const { pending, search } = useSearchBox();
  return (
    <SearchRegion label={label} wide={wide}>
      <SearchForm action="/search" onSubmit={search}>
        <SearchIcon />
        <SearchInput
          type="search"
          name="q"
          maxLength={MAX_QUERY}
          aria-label={label}
          placeholder={label}
        />
        <SearchSpinnerSlot>
          <Spinner active={pending} label={searching} muted />
        </SearchSpinnerSlot>
      </SearchForm>
    </SearchRegion>
  );
}
