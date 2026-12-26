import { Combobox } from "@base-ui/react/combobox";
import { Check, ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/shared/utils";

export function BandPickerField({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <div className={cn("w-72 max-w-full transition-opacity", busy && "opacity-60")}>{children}</div>
  );
}

export function BandPickerInputGroup({ children }: { children: ReactNode }) {
  return <Combobox.InputGroup className="relative">{children}</Combobox.InputGroup>;
}

export function BandPickerInput({ id, placeholder }: { id: string; placeholder: string }) {
  return (
    <Combobox.Input
      id={id}
      placeholder={placeholder}
      className="h-8 w-full rounded-lg border border-input bg-transparent pr-8 pl-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
    />
  );
}

export function BandPickerTrigger({ label }: { label: string }) {
  return (
    <Combobox.Trigger
      aria-label={label}
      className="absolute inset-y-0 right-0 flex w-8 items-center justify-center text-muted-foreground"
    >
      <ChevronDown aria-hidden="true" className="size-4" />
    </Combobox.Trigger>
  );
}

export function BandPickerPopup({ children }: { children: ReactNode }) {
  return (
    <Combobox.Portal>
      <Combobox.Positioner sideOffset={4} className="z-50 outline-none">
        <Combobox.Popup className="w-[var(--anchor-width)] max-w-[var(--available-width)] rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-border">
          {children}
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  );
}

export function BandPickerEmpty({ children }: { children: string }) {
  return (
    <Combobox.Empty className="px-3 py-2 text-sm text-muted-foreground empty:hidden">
      {children}
    </Combobox.Empty>
  );
}

export function BandPickerList({ children }: { children: Combobox.List.Props["children"] }) {
  return (
    <Combobox.List className="max-h-[min(20rem,var(--available-height))] overflow-y-auto overscroll-contain p-1 outline-none data-empty:p-0">
      {children}
    </Combobox.List>
  );
}

export function BandPickerItem({ value, children }: { value: unknown; children: string }) {
  return (
    <Combobox.Item
      value={value}
      className="flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none data-highlighted:bg-muted"
    >
      <span className="flex size-4 items-center justify-center">
        <Combobox.ItemIndicator>
          <Check aria-hidden="true" className="size-4" />
        </Combobox.ItemIndicator>
      </span>
      {children}
    </Combobox.Item>
  );
}
