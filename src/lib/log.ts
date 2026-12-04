// KPI logging: always to the server console; also to Supabase when it is configured.
// Tables are defined in supabase/schema.sql.

export async function logRow(table: "events" | "ai_logs", row: Record<string, unknown>) {
  console.log(`[${table}]`, JSON.stringify(row));
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    console.warn(`[supabase] not configured (SUPABASE_URL ${url ? "set" : "missing"}, SUPABASE_SERVICE_ROLE_KEY ${key ? "set" : "missing"})`);
    return;
  }
  try {
    const headers: Record<string, string> = {
      apikey: key,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    };
    // Legacy service_role keys are JWTs and also go in Authorization; new sb_secret_ keys go in apikey only.
    if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;
    const res = await fetch(`${url.replace(/\/+$/, "")}/rest/v1/${table}`, {
      method: "POST",
      headers,
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) console.error(`[${table}] Supabase insert failed: HTTP ${res.status}`, await res.text());
    else console.log(`[${table}] saved to Supabase`);
  } catch (err) {
    console.error(`[${table}] Supabase insert failed`, err);
  }
}
