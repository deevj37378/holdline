import { neutralImage, neutralSize } from "@/lib/og/neutral";

export const size = neutralSize;
export const contentType = "image/png";
export const alt = "HoldLine";
export default function Image() {
  return neutralImage();
}
