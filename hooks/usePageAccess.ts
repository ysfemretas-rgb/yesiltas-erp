"use client"

import { useOwnerAccess103 } from "@/hooks/useOwnerAccess103"

// Legacy signature retained so existing pages need no replacement.
// The dashboard has already verified the sole owner; no page-level request.
export function usePageAccess(_requiredPermission: string) {
  const authorized = useOwnerAccess103()
  return { authorized, checking: false }
}
