import { redirect } from "next/navigation"

// Personnel management is paused. Existing staff records and assignment data are retained.
export default function StaffPage() {
  redirect("/dashboard")
}
