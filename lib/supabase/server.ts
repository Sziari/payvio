import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

/** Supabase client acting as the signed-in user. Row Level Security applies. */
export async function createSupabaseServer() {
  const cookieStore = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!.trim(), process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!.trim(), {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component; the middleware refreshes the session instead.
        }
      },
    },
  });
}

/**
 * Supabase client with the service role key. Bypasses Row Level Security.
 * Only for server code that must write tokens or handle webhooks. Never import in the browser.
 */
export function createSupabaseAdmin() {
  // .trim(): a key pasted with a stray space or line break otherwise fails before any request is sent
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set. See docs/SETUP.md.");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!.trim(), key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
