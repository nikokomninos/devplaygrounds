import { forwardToDjango } from "@/lib/server/django";

export async function POST(request: Request) {
  return forwardToDjango("/api/playgrounds", "POST", request);
}
