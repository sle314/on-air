import { useState } from "react";

export function useFallibleImage() {
  const [failed, setFailed] = useState(false);
  return { failed, fail: () => setFailed(true) };
}
