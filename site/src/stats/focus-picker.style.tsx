import { X } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

export function FocusPickerBox({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <div
      className="flex flex-wrap items-end gap-x-3 gap-y-2.5 text-sm"
      data-pending={busy || undefined}
    >
      {children}
    </div>
  );
}

export function ClearBothButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={onClick}>
      <X aria-hidden />
      {children}
    </Button>
  );
}

export function NameInputBox({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-0.5">{children}</div>;
}

export function NameLabel({ htmlFor, children }: { htmlFor: string; children: string }) {
  return (
    <label htmlFor={htmlFor} className="text-muted-foreground text-xs">
      {children}
    </label>
  );
}

export function NameFieldBox({ children }: { children: ReactNode }) {
  return <div className="relative">{children}</div>;
}

export function NameField({
  forSongs,
  ...props
}: Omit<ComponentProps<typeof Input>, "className"> & {
  forSongs: boolean;
}) {
  return (
    <Input {...props} className={forSongs ? "w-80 max-w-full pr-8" : "w-56 max-w-full pr-8"} />
  );
}

export function ClearFieldButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="absolute inset-y-0 right-0 flex w-8 items-center justify-center text-muted-foreground hover:text-foreground"
    >
      <X aria-hidden className="size-4" />
    </button>
  );
}
