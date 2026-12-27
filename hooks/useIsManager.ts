"use client"

import { useOwnerAccess103 } from "@/hooks/useOwnerAccess103"

export function useIsManager(): boolean {
  return useOwnerAccess103()
}
