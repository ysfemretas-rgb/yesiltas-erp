// v103-RC3: retired endpoint. Kept as a harmless tombstone for stale cron calls.
// No environment variable, database client, external fetch or import is used.
export const dynamic = "force-dynamic"

export async function GET() {
  return Response.json({ status: "retired", message: "Otomatik piyasa taraması kaldırıldı." }, { status: 410 })
}
