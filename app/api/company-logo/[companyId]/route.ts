import { NextResponse } from "next/server";
import { isDemo } from "@/lib/env";
import { demoStore } from "@/lib/data/demo";
import { readLogo } from "@/lib/company-logo";
import { createSupabaseAdmin } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A company's logo. Public, because it appears on invoices sent to clients.
export async function GET(_req: Request, { params }: { params: Promise<{ companyId: string }> }) {
  const { companyId } = await params;
  if (!UUID.test(companyId)) return new NextResponse(null, { status: 404 });
  let path: string | null = null;
  if (isDemo) path = demoStore().company.id === companyId ? demoStore().company.logoPath : null;
  else {
    const { data } = await createSupabaseAdmin().from("companies").select("logo_path").eq("id", companyId).maybeSingle();
    path = data?.logo_path ?? null;
  }
  const logo = await readLogo(path);
  if (!logo) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(logo.bytes), {
    headers: {
      "Content-Type": logo.mime,
      "Cache-Control": "public, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
