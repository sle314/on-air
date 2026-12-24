export function FavoritesLoadErrorText({ children }: { children: string }) {
  return (
    <p role="alert" className="py-2 text-sm text-destructive">
      {children}
    </p>
  );
}
