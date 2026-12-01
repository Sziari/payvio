import "server-only";
import { randomBytes } from "node:crypto";
import { isDemo } from "@/lib/env";
import { demoStore } from "@/lib/data/demo";
import { createSupabaseAdmin } from "@/lib/supabase/server";

// Estimate attachments (plans, photos, PDFs) live in a private bucket that only the server touches.

const BUCKET = "estimate-files";

/** PDF, PNG or JPG, checked by the file's actual bytes. */
export function estimateFileType(bytes: Uint8Array): "application/pdf" | "image/png" | "image/jpeg" | null {
  if (bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return "application/pdf";
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  return null;
}

export async function storeEstimateFile(companyId: string, estimateId: string, bytes: Uint8Array, mime: string, name: string): Promise<string> {
  const safe = name.replace(/[^\w.\- ]+/g, "").trim().slice(0, 80) || "file";
  const path = `${companyId}/${estimateId}/${randomBytes(6).toString("hex")}-${safe}`;
  if (isDemo) {
    demoStore().files.set(path, { bytes, mime });
    return path;
  }
  const { error } = await createSupabaseAdmin().storage.from(BUCKET).upload(path, bytes, { contentType: mime, upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

export async function readEstimateFile(path: string): Promise<Uint8Array | null> {
  if (isDemo) return demoStore().files.get(path)?.bytes ?? null;
  const { data, error } = await createSupabaseAdmin().storage.from(BUCKET).download(path);
  return error || !data ? null : new Uint8Array(await data.arrayBuffer());
}

export async function removeEstimateFile(path: string): Promise<void> {
  if (isDemo) {
    demoStore().files.delete(path);
    return;
  }
  await createSupabaseAdmin().storage.from(BUCKET).remove([path]);
}
