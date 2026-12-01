"use server";

import { revalidatePath } from "next/cache";
import { respondToChangeOrder } from "@/lib/data/public-change-order";

/** The client's answer from the approval link. No sign-in; the token is the key. */
export async function answerChangeOrder(token: string, approve: boolean, name: string, reason: string): Promise<{ error: string | null }> {
  const n = String(name ?? "").trim().slice(0, 120);
  if (approve && n.length < 2) return { error: "Type your full name to approve." };
  const error = await respondToChangeOrder(String(token), !!approve, n, String(reason ?? "").trim().slice(0, 1000));
  revalidatePath(`/co/${token}`);
  return { error };
}
