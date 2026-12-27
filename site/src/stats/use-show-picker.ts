import { useRouter } from "next/navigation";
import { type ChangeEvent, useTransition } from "react";
import { showStatsPath } from "@/shared/urls";

/** Opens the picked show's stats on its own page. */
export function useShowPicker() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const choose = (event: ChangeEvent<HTMLSelectElement>) => {
    const slug = event.target.value;
    if (slug) startTransition(() => router.push(showStatsPath(slug, "highlights")));
  };
  return { pending, choose };
}
