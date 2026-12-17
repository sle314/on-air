import { useRouter } from "next/navigation";
import { type FormEvent, useTransition } from "react";
import { searchPath } from "@/shared/urls";

export function useSearchBox() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = new FormData(event.currentTarget).get("q")?.toString() ?? "";
    startTransition(() => router.push(searchPath(query)));
  };
  return { pending, search };
}
