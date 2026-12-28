import { getMeta, setMeta } from "./db";
import type { DiscoveryResponse } from "@/types/books";

const DISMISSED_DISCOVERY_KEY = "dismissed_discovery_isbns";
const CACHED_DISCOVERY_KEY = "cached_discovery_response";

export async function getDismissedDiscoveryKeys(): Promise<string[]> {
  try {
    const raw = await getMeta(DISMISSED_DISCOVERY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export async function addDismissedDiscoveryKey(key: string): Promise<string[]> {
  const existing = await getDismissedDiscoveryKeys();
  const normalized = key.trim();
  if (!normalized || existing.includes(normalized)) return existing;
  const next = [...existing, normalized];
  await setMeta(DISMISSED_DISCOVERY_KEY, JSON.stringify(next));
  return next;
}

export async function getCachedDiscovery(): Promise<DiscoveryResponse | null> {
  try {
    const raw = await getMeta(CACHED_DISCOVERY_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as DiscoveryResponse;
  } catch {
    return null;
  }
}

export async function setCachedDiscovery(
  response: DiscoveryResponse
): Promise<void> {
  try {
    await setMeta(CACHED_DISCOVERY_KEY, JSON.stringify(response));
  } catch {
    // Non-fatal cache write failure
  }
}
