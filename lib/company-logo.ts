import "server-only";
import { randomBytes } from "node:crypto";
import { isDemo } from "@/lib/env";
import { demoStore } from "@/lib/data/demo";
import { createSupabaseAdmin } from "@/lib/supabase/server";

// Company logos live in a private storage bucket that only the server can touch.
// Anyone can see a company's logo through /api/company-logo/<companyId> (logos aren't secret).

const BUCKET = "company-logos";
export const MAX_LOGO_BYTES = 2 * 1024 * 1024;

/** PNG or JPG, checked by the file's actual bytes, not just its name. */
export function logoType(bytes: Uint8Array): "image/png" | "image/jpeg" | null {
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  return null;
}

export async function storeLogo(companyId: string, bytes: Uint8Array, mime: "image/png" | "image/jpeg"): Promise<string> {
  const path = `${companyId}/logo-${randomBytes(6).toString("hex")}.${mime === "image/png" ? "png" : "jpg"}`;
  if (isDemo) {
    demoStore().files.set(path, { bytes, mime });
    return path;
  }
  const { error } = await createSupabaseAdmin().storage.from(BUCKET).upload(path, bytes, { contentType: mime, upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

export async function removeLogoFile(path: string | null) {
  if (!path) return;
  if (isDemo) {
    demoStore().files.delete(path);
    return;
  }
  await createSupabaseAdmin().storage.from(BUCKET).remove([path]);
}

export async function readLogo(path: string | null): Promise<{ bytes: Uint8Array; mime: string } | null> {
  if (!path) return null;
  if (isDemo) return demoStore().files.get(path) ?? null;
  const { data, error } = await createSupabaseAdmin().storage.from(BUCKET).download(path);
  if (error || !data) return null;
  const bytes = new Uint8Array(await data.arrayBuffer());
  const mime = logoType(bytes);
  return mime ? { bytes, mime } : null;
}

/** URL for <img>; changes whenever the logo changes, so browsers never show an old one. */
export function logoUrl(companyId: string, path: string | null): string | null {
  return path ? `/api/company-logo/${companyId}?v=${encodeURIComponent(path.split("/").pop() ?? "")}` : null;
}
