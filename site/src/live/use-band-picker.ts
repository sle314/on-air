import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { type BandChoice, liveStatsHref } from "@/live/live-stats-page.helpers";

/** Opens the picked band's highlights, its address dropping the last band's tour. */
export function useBandPicker() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const choose = (band: BandChoice | null) => {
    if (band) startTransition(() => router.push(liveStatsHref(band.slug)));
  };
  return {
    pending,
    choose,
    label: (band: BandChoice) => band.name,
    same: (one: BandChoice, other: BandChoice) => one.slug === other.slug,
  };
}
