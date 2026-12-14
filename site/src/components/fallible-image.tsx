"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";

/** An image that removes itself when it fails to load, uncovering whatever sits behind it. */
export function FallibleImage(props: ImageProps) {
  const [failed, setFailed] = useState(false);
  return failed ? null : <Image {...props} onError={() => setFailed(true)} />;
}
