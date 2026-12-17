"use client";

import Image, { type ImageProps } from "next/image";
import { useFallibleImage } from "@/artwork/use-fallible-image";

/** An image that removes itself when it fails to load, uncovering whatever sits behind it. */
export function FallibleImage(props: ImageProps) {
  const { failed, fail } = useFallibleImage();
  return failed ? null : <Image {...props} onError={fail} />;
}
