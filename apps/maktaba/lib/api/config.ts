/** Base URL for Maktaba HTTP API (Next.js deployment), no trailing slash. */
export function apiUrl(path: string): string {
  const base = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, "");
  return `${base}${path}`;
}