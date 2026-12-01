"use server";

import { revalidatePath } from "next/cache";
import { respondToEstimate } from "@/lib/data/public-estimate";

/** The client's answer from the estimate link. No sign-in; the token is the key. */
export async function answerEstimate(token: string, accept: boolean, name: string, reason: string, agreed: boolean): Promise<{ error: string | null }> {
  const n = String(name ?? "").trim().slice(0, 120);
  if (accept && n.length < 2) return { error: "Type your full name to accept." };
  if (accept && !agreed) return { error: "Tick the box to confirm you accept the estimate." };
  const error = await respondToEstimate(String(token), !!accept, n, String(reason ?? "").trim().slice(0, 1000));
  revalidatePath(`/e/${token}`);
  return { error };
}
