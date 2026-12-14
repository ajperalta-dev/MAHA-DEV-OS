import { z } from "zod";
import { workspace } from "@/lib/auth";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const id = z.uuid().safeParse((await params).id);
  const org = z.uuid().safeParse(new URL(request.url).searchParams.get("org"));
  if (!id.success || !org.success) return new Response(null, { status: 404 });
  const { db } = await workspace(org.data);
  const result = await db
    .from("proposal_documents")
    .select("file_name,payload")
    .eq("org_id", org.data)
    .eq("id", id.data)
    .maybeSingle();
  if (!result.data) return new Response(null, { status: 404 });
  const filename = encodeURIComponent(result.data.file_name).replace(
    /[!'()*]/g,
    (c) => "%" + c.charCodeAt(0).toString(16),
  );
  return new Response(
    new Uint8Array(Buffer.from(result.data.payload, "base64")),
    {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": "attachment; filename*=UTF-8''" + filename,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    },
  );
}
