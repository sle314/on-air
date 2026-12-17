import type { ComponentProps } from "react";

export function NewTabLink(props: Omit<ComponentProps<"a">, "className" | "rel" | "target">) {
  return <a {...props} className="hover:underline" rel="noopener noreferrer" target="_blank" />;
}
