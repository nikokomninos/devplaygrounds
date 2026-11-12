import { forwardToDjango } from "@/lib/server/django";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  return forwardToDjango(
    `/api/playgrounds/${encodeURIComponent(id)}/unpublish`,
    "POST",
    request,
  );
}
