export function RowErrorText({ children }: { children: string }) {
  return (
    <p role="alert" className="basis-full text-sm text-destructive">
      {children}
    </p>
  );
}
