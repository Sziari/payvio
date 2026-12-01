import { NextResponse } from "next/server";
import { loadContext } from "@/lib/data/context";
import { readEstimateFile } from "@/lib/estimate-files";

// An estimate attachment, for signed-in members of the company.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; n: string }> }) {
  const { id, n } = await params;
  const ctx = await loadContext();
  if (!ctx.repo) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const est = await ctx.repo.getEstimate(id);
  const file = est?.files[Number(n)];
  if (!file) return NextResponse.json({ error: "File not found" }, { status: 404 });
  const bytes = await readEstimateFile(file.path);
  if (!bytes) return NextResponse.json({ error: "File not found" }, { status: 404 });
  return new NextResponse(new Uint8Array(bytes), {
    headers: { "Content-Type": file.mime, "Content-Disposition": `inline; filename="${file.name.replace(/"/g, "")}"`, "Cache-Control": "private, no-store" },
  });
}
