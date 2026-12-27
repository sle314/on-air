import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { type BandChoice, pickedBandHref } from "@/live/live-stats-page.helpers";

/** Opens the picked band's stats on its own page. */
export function useBandPicker() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const choose = (band: BandChoice | null) => {
    if (band) startTransition(() => router.push(pickedBandHref(band.slug)));
  };
  return {
    pending,
    choose,
    label: (band: BandChoice) => band.name,
    same: (one: BandChoice, other: BandChoice) => one.slug === other.slug,
  };
}
