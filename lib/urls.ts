/** A web address someone typed: adds https:// if missing. Returns null for blank, "invalid" if it isn't a normal https link. */
export function cleanHttpsUrl(input: string | null | undefined): string | null | "invalid" {
  let v = (input ?? "").trim().slice(0, 500);
  if (!v) return null;
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  try {
    const u = new URL(v);
    if (u.protocol !== "https:" || !u.hostname.includes(".")) return "invalid";
    return u.toString();
  } catch {
    return "invalid";
  }
}
