import { useCallback, useEffect, useRef, useState } from "react";
import { panelShift } from "@/shared/dropdown.helpers";

export function useDropdown() {
  const details = useRef<HTMLDetailsElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState(0);
  const [open, setOpen] = useState(false);
  // Wrapping filters can push the button anywhere, so the panel is re-placed on open and resize.
  const placePanel = useCallback(() => {
    const box = panel.current?.getBoundingClientRect();
    const isOpen = details.current?.open ?? false;
    const width = document.documentElement.clientWidth;
    setShift((current) => (isOpen && box ? panelShift(box, current, width) : 0));
  }, []);
  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", placePanel);
    return () => window.removeEventListener("resize", placePanel);
  }, [open, placePanel]);
  useEffect(() => {
    const close = (event: Event) => {
      const element = details.current;
      if (!element?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        element.open = false;
        element.querySelector("summary")?.focus();
      } else if (event.target instanceof Node && !element.contains(event.target)) {
        element.open = false;
      }
    };
    // A form inside it applies without leaving the page, so the panel would stay over the results.
    const submitted = () => {
      if (details.current) details.current.open = false;
    };
    const element = details.current;
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    element?.addEventListener("submit", submitted);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
      element?.removeEventListener("submit", submitted);
    };
  }, []);
  const syncOpen = () => {
    setOpen(details.current?.open ?? false);
    placePanel();
  };
  return { detailsRef: details, panelRef: panel, shift, syncOpen };
}
