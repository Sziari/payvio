import { redirect } from "next/navigation";
import { isDemo } from "@/lib/env";
import { loadContext } from "@/lib/data/context";
import { AuthTabs } from "../auth-tabs";

export default async function SignupPage() {
  if (!isDemo && (await loadContext()).user) redirect("/dashboard");
  return <AuthTabs initial="signup" />;
}
