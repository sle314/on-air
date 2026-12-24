import { ImageResponse } from "next/og";
import { AppIconTile } from "@/layout/app-icon.style";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(<AppIconTile size={size.width} />, size);
}
