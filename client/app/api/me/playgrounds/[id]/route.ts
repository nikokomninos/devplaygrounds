import { forwardToDjango } from "@/lib/server/django";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  return forwardToDjango(
    `/api/me/playgrounds/${encodeURIComponent(id)}`,
    "GET",
  );
}
