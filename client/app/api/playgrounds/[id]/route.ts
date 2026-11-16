import { getPublicPlayground } from "@/lib/server/playgrounds";
import { forwardToDjango } from "@/lib/server/django";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  return forwardToDjango(
    `/api/playgrounds/${encodeURIComponent(id)}`,
    "PUT",
    request,
  );
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const query = new URL(request.url).searchParams.toString();

  return forwardToDjango(
    `/api/playgrounds/${encodeURIComponent(id)}?${query}`,
    "DELETE",
    request,
  );
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const result = await getPublicPlayground(id);

  return Response.json(result.ok ? result.data : result.problem, {
    status: result.ok ? 200 : result.problem.status,
    headers: {
      "Cache-Control": "no-store",
      ...(!result.ok ? { "Content-Type": "application/problem+json" } : {}),
    },
  });
}
