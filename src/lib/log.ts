// KPI logging: always to the server console; also to Supabase when it is configured.
// Tables are defined in supabase/schema.sql.

export async function logRow(table: "events" | "ai_logs", row: Record<string, unknown>) {
  console.log(`[${table}]`, JSON.stringify(row));
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return;
  try {
    await fetch(`${url}/rest/v1/${table}`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(3000),
    });
  } catch (err) {
    console.error(`[${table}] Supabase insert failed`, err);
  }
}
