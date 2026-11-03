import { forwardToDjango } from "@/lib/server/django";

export async function GET() {
  return forwardToDjango("/api/languages", "GET");
}
