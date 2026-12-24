import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/shared/ui/button";

export function SignInPromptBox({ children }: { children: ReactNode }) {
  return <div className="flex flex-col items-start gap-3">{children}</div>;
}

export function SignInText({ children }: { children: string }) {
  return <p className="text-muted-foreground">{children}</p>;
}

export function SignInButton(props: Omit<ComponentProps<typeof Button>, "className">) {
  return <Button {...props} />;
}
