import { NextResponse } from "next/server";
import { estimateByToken } from "@/lib/data/public-estimate";
import { readEstimateFile } from "@/lib/estimate-files";

// An estimate attachment from the client's link. No sign-in; the long random token is the key.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string; n: string }> }) {
  const { token, n } = await params;
  const found = await estimateByToken(token);
  const file = found?.est.files[Number(n)];
  if (!file) return NextResponse.json({ error: "File not found" }, { status: 404 });
  const bytes = await readEstimateFile(file.path);
  if (!bytes) return NextResponse.json({ error: "File not found" }, { status: 404 });
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": `inline; filename="${file.name.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
