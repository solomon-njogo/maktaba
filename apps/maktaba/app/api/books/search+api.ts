import { searchGlobalCatalog } from "@/server/catalog-search";
import { jsonError } from "@/server/route-response";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q") ?? "";
    const limitParam = searchParams.get("limit");
    const limit = limitParam ? Number(limitParam) : undefined;
    const response = await searchGlobalCatalog(query, limit);
    return Response.json(response);
  } catch (error) {
    return jsonError(error);
  }
}
