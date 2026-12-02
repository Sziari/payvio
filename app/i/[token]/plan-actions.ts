"use server";

import { revalidatePath } from "next/cache";
import { addDays, isValidISODate, todayISO } from "@/lib/dates";
import { planClientPayment } from "@/lib/data/public-invoice";

/** "We'll pay through our AP system": the client picks the date. No sign-in; the token is the key. */
export async function planPayment(token: string, date: string, reference: string): Promise<{ error: string | null }> {
  const today = todayISO();
  if (!isValidISODate(date) || date < today || date > addDays(today, 180)) return { error: "Pick a payment date within the next 6 months." };
  const ok = await planClientPayment(String(token), date, String(reference ?? "").trim().slice(0, 80) || null);
  revalidatePath(`/i/${token}`);
  return { error: ok ? null : "This invoice can't be updated any more." };
}
