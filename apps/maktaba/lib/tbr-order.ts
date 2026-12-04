import { getMeta, setMeta } from "./offline/db";

const TBR_ORDER_KEY = "tbrOrder";

export async function getTbrOrder(): Promise<string[]> {
  const raw = await getMeta(TBR_ORDER_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string" && item.length > 0);
  } catch {
    return [];
  }
}

export async function saveTbrOrder(keys: readonly string[]): Promise<void> {
  await setMeta(TBR_ORDER_KEY, JSON.stringify(keys));
}
