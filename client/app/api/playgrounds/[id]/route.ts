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
