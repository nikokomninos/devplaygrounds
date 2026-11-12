import { forwardToDjango } from "@/lib/server/django";

interface ExecutionEventsRouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  request: Request,
  context: ExecutionEventsRouteContext,
) {
  const { id } = await context.params;

  return forwardToDjango(
    `/api/executions/${encodeURIComponent(id)}/events`,
    "GET",
    request,
  );
}
