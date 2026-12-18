import type { ReactNode } from "react";

export function ShowHeaderRow({ children }: { children: ReactNode }) {
  return <header className="flex flex-col gap-6 sm:flex-row sm:items-end">{children}</header>;
}

export function ShowHeaderDetails({ children }: { children: ReactNode }) {
  return <div className="space-y-2">{children}</div>;
}

export function ShowTitle({ children }: { children: string }) {
  return <h1 className="font-heading text-3xl font-semibold tracking-tight">{children}</h1>;
}

export function ShowDescription({ children }: { children: string }) {
  return <p className="max-w-prose text-muted-foreground">{children}</p>;
}

export function ShowProgress({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

export function HeaderLoadingStack({ children }: { children: ReactNode }) {
  return <div className="space-y-8">{children}</div>;
}

export function HeaderLoadingRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-6 sm:flex-row sm:items-end">{children}</div>;
}

export function TabsLoadingRow({ children }: { children: ReactNode }) {
  return <div className="border-b">{children}</div>;
}

export function TabLoading({ children }: { children: ReactNode }) {
  return <div className="-mb-px border-b-2 border-transparent py-2">{children}</div>;
}
