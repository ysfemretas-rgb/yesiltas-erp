"use client"

import { createContext, useContext } from "react"

// Supplied only by the dashboard after Supabase owner verification.
// Default deny: no browser storage, role claim, or network fallback.
export const OwnerAccessContext = createContext(false)

export function useOwnerAccess103(): boolean {
  return useContext(OwnerAccessContext)
}
