import { forwardToDjango } from "@/lib/server/django";

interface ExecutionRouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: ExecutionRouteContext) {
  const { id } = await context.params;

  return forwardToDjango(
    `/api/executions/${encodeURIComponent(id)}`,
    "GET",
    request,
  );
}

export async function POST(request: Request, context: ExecutionRouteContext) {
  const { id } = await context.params;

  return forwardToDjango(
    `/api/executions/${encodeURIComponent(id)}`,
    "POST",
    request,
  );
}
