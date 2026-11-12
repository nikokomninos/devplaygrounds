import { forwardToDjango } from "@/lib/server/django";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.toString();

  return forwardToDjango(
    query ? `/api/me/playgrounds?${query}` : "/api/me/playgrounds",
    "GET",
  );
}
