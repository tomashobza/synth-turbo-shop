// Liveness only: it must answer before the database is migrated, since e2e boots servers first.
export function GET() {
  return Response.json({ status: "ok" });
}
