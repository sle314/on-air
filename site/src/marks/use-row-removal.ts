import { useRef, useState } from "react";

/** A row's one-way button on the visitor's own list, which the server drew from what they
 * keep: it needs no load, and a saved removal redraws the page without the row. While it
 * saves the button stays enabled, as disabling it would drop a keyboard user's focus, and
 * presses are ignored. `save` gives the error to show, or null once saved. */
export function useRowRemoval<E>(save: () => Promise<E | null>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<E | null>(null);
  // State alone would let two quick presses through before the next render.
  const saving = useRef(false);
  return {
    busy,
    error,
    remove: async () => {
      if (saving.current) return;
      saving.current = true;
      setBusy(true);
      setError(null);
      try {
        setError(await save());
      } finally {
        saving.current = false;
        setBusy(false);
      }
    },
  };
}
