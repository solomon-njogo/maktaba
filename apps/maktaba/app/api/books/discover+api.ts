import { discoverBooks } from "@/server/discovery";
import { HttpError } from "@/server/http-error";
import { jsonError } from "@/server/route-response";
import type { DiscoveryRequest } from "@/types/books";

function parsePositiveInt(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const num = Number(raw);
  return Number.isFinite(num) ? num : undefined;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const response = await discoverBooks({
      limit: parsePositiveInt(searchParams.get("limit")),
      popularLimit: parsePositiveInt(searchParams.get("popularLimit")),
      refreshSeed: parsePositiveInt(searchParams.get("refreshSeed")),
    });
    return Response.json(response);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    let body: DiscoveryRequest = {};
    const text = await request.text();
    if (text.trim()) {
      try {
        const parsed = JSON.parse(text) as unknown;
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new HttpError(400, "Request body must be a JSON object.");
        }
        body = parsed as DiscoveryRequest;
      } catch (error) {
        if (error instanceof HttpError) throw error;
        throw new HttpError(400, "Invalid JSON request body.");
      }
    }
    const response = await discoverBooks(body);
    return Response.json(response);
  } catch (error) {
    return jsonError(error);
  }
}
