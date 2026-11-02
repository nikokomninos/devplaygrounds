import { forwardToDjango } from "@/lib/server/django";

export async function GET() {
  return forwardToDjango("/api/me", "GET");
}

export async function PATCH(request: Request) {
  return forwardToDjango("/api/me", "PATCH", request);
}
