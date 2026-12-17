import { useEffect, useRef } from "react";

export function useLoadFailed(takeFocus: boolean) {
  const retryRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (takeFocus) retryRef.current?.focus();
  }, [takeFocus]);
  return { retryRef };
}
