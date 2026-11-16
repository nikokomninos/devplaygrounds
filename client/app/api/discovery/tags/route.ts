import { publicDiscoveryResponse } from "@/lib/server/discovery";

export async function GET(request: Request) {
  return publicDiscoveryResponse(
    `/api/discovery/tags${new URL(request.url).search}`,
  );
}
