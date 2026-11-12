import { forwardToDjango } from "@/lib/server/django";

export function POST(request: Request) {
  return forwardToDjango("/api/executions/identity", "POST", request);
}
