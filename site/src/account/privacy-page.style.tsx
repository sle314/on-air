import type { ReactNode } from "react";

export function PrivacySection({ children }: { children: ReactNode }) {
  return <section className="max-w-prose space-y-2">{children}</section>;
}

export function PrivacyHeading({ children }: { children: string }) {
  return <h2 className="font-heading text-lg font-semibold">{children}</h2>;
}

export function PrivacyText({ children }: { children: string }) {
  return <p className="text-muted-foreground">{children}</p>;
}

export function PrivacyContactLink({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} rel="noopener" className="font-medium underline underline-offset-4">
      {children}
    </a>
  );
}
