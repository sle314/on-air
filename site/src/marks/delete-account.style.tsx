import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/shared/ui/button";

type Props = Omit<ComponentProps<typeof Button>, "className" | "variant">;

export function DeleteBox({ children }: { children: ReactNode }) {
  return (
    <section className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t pt-6">
      {children}
    </section>
  );
}

export function DeleteWarning({ children }: { children: string }) {
  return <p className="w-full text-sm">{children}</p>;
}

export function DeleteButton(props: Props) {
  return <Button variant="destructive" {...props} />;
}

export function KeepButton(props: Props) {
  return <Button variant="outline" {...props} />;
}

export function DeleteError({ children }: { children: string }) {
  return (
    <p role="alert" className="w-full text-sm text-destructive">
      {children}
    </p>
  );
}
