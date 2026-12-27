// UI gate only. Supabase Auth, RLS and the RC4 profile constraint remain authoritative.
export function isOwnerProfile(profile: unknown): boolean {
  if (!profile || typeof profile !== "object") return false
  const p = profile as Record<string, unknown>
  return p.username === "admin" && p.role === "Yönetici" && p.is_active === true
}
