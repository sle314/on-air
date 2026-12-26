export const THEMES = ["colorful", "system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
export const DEFAULT_THEME: Theme = "colorful";

const STORAGE_KEY = "theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";
const THEME_CHANGED = "themechange";

/** Runs in <head> before the first paint, so a stored or system theme never flashes another. */
export const themeScript = `(function(){try{var t=localStorage.getItem("${STORAGE_KEY}")||"${DEFAULT_THEME}";var c=document.documentElement.classList;c.toggle("dark",t==="dark"||t==="colorful"||(t==="system"&&matchMedia("${DARK_QUERY}").matches));c.toggle("colorful",t==="colorful")}catch(e){}})()`;

// Where storage is refused (some private modes), the choice lasts for this page only.
let unstored: Theme = DEFAULT_THEME;

export function storedTheme(): Theme {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return THEMES.find((theme) => theme === stored) ?? DEFAULT_THEME;
  } catch {
    return unstored;
  }
}

function paint(theme: Theme): void {
  const dark =
    theme === "dark" ||
    theme === "colorful" ||
    (theme === "system" && matchMedia(DARK_QUERY).matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.classList.toggle("colorful", theme === "colorful");
}

export function applyTheme(theme: Theme): void {
  unstored = theme;
  try {
    if (theme === DEFAULT_THEME) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Kept in `unstored` instead.
  }
  paint(theme);
  window.dispatchEvent(new Event(THEME_CHANGED));
}
/** Repaints and notifies on any change: the toggle, another tab, or the system theme. */
export function subscribeToTheme(onChange: () => void): () => void {
  const system = matchMedia(DARK_QUERY);
  const repaint = () => {
    paint(storedTheme());
    onChange();
  };
  window.addEventListener(THEME_CHANGED, onChange);
  window.addEventListener("storage", repaint);
  system.addEventListener("change", repaint);
  return () => {
    window.removeEventListener(THEME_CHANGED, onChange);
    window.removeEventListener("storage", repaint);
    system.removeEventListener("change", repaint);
  };
}
