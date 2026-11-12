import { forwardToDjango } from "@/lib/server/django";

interface TerminalTicketRouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(
  request: Request,
  context: TerminalTicketRouteContext,
) {
  const { id } = await context.params;

  return forwardToDjango(
    `/api/executions/${encodeURIComponent(id)}/terminal-ticket`,
    "POST",
    request,
  );
}
