import { redirect } from "next/navigation";
import { isDemo } from "@/lib/env";
import { loadContext } from "@/lib/data/context";
import { AuthTabs } from "../auth-tabs";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ link?: string }> }) {
  const { link } = await searchParams;
  // Already signed in (and not in demo mode): go straight to the app
  if (!isDemo && (await loadContext()).user) redirect("/dashboard");
  return (
    <AuthTabs
      initial="signin"
      notice={link === "expired" ? "That email link has expired or was already used. Sign in, or ask for a new link." : null}
    />
  );
}
