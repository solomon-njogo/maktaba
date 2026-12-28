import type { Viewport } from "next"

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FFFFFF",
  // Keep form fields visible above the on-screen keyboard on phones.
  interactiveWidget: "resizes-content",
}
