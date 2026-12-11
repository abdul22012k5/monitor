import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

type Ctx = {
  req: Request;
  user: { id: string; email?: string };
  db: ReturnType<typeof createClient>;
  vehicleId: string;
};

type RouteHandler = (ctx: Ctx, params: string[]) => Promise<Response>;

const routes: Array<{ method: string; pattern: RegExp; handler: RouteHandler }> = [
  { method: "GET", pattern: /^\/vehicles$/, handler: listVehicles },
  { method: "POST", pattern: /^\/vehicles$/, handler: createVehicle },
  { method: "GET", pattern: /^\/vehicles\/([^/]+)$/, handler: getVehicle },
  { method: "DELETE", pattern: /^\/vehicles\/([^/]+)$/, handler: deleteVehicle },
  { method: "GET", pattern: /^\/vehicles\/([^/]+)\/telemetry(\?.*)?$/, handler: getTelemetry },
  { method: "POST", pattern: /^\/vehicles\/([^/]+)\/telemetry$/, handler: postTelemetry },
  { method: "GET", pattern: /^\/vehicles\/([^/]+)\/diagnostics$/, handler: getDiagnostics },
  { method: "POST", pattern: /^\/vehicles\/([^/]+)\/diagnostics\/([^/]+)\/clear$/, handler: clearDtc },
  { method: "GET", pattern: /^\/vehicles\/([^/]+)\/events$/, handler: getEvents },
  { method: "GET", pattern: /^\/stats$/, handler: getStats },
];

async function listVehicles({ db, user }: Ctx) {
  const { data, error } = await db
    .from("vehicles")
    .select("id, name, model, color, odometer_km, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });
  if (error) return json({ error: error.message }, 500);
  return json({ data });
}

async function createVehicle({ db, user, req }: Ctx) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body.name !== "string" || !body.name.trim() ||
    typeof body.model !== "string" || !body.model.trim()) {
    return json({ error: "name and model are required" }, 400);
  }
  const color = typeof body.color === "string" && /^#[0-9a-fA-F]{6}$/.test(body.color)
    ? body.color : "#2f81f7";
  const { data, error } = await db
    .from("vehicles")
    .insert({ user_id: user.id, name: body.name.trim().slice(0, 60), model: body.model.trim().slice(0, 60), color })
    .select()
    .single();
  if (error) return json({ error: error.message }, 500);
  return json({ data }, 201);
}

async function getVehicle({ db, user, vehicleId }: Ctx) {
  const { data, error } = await db
    .from("vehicles")
    .select("*")
    .eq("id", vehicleId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) return json({ error: error.message }, 500);
  if (!data) return json({ error: "vehicle not found" }, 404);
  return json({ data });
}

async function deleteVehicle({ db, user, vehicleId }: Ctx) {
  const { error, count } = await db
    .from("vehicles")
    .delete({ count: "exact" })
    .eq("id", vehicleId)
    .eq("user_id", user.id);
  if (error) return json({ error: error.message }, 500);
  if (!count) return json({ error: "vehicle not found" }, 404);
  return json({ data: { deleted: count } });
}

async function getTelemetry({ db, user, vehicleId, req }: Ctx) {
  const url = new URL(req.url);
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") ?? "50", 10) || 50, 1), 500);
  const owner = await db.from("vehicles").select("id").eq("id", vehicleId).eq("user_id", user.id).maybeSingle();
  if (owner.error) return json({ error: owner.error.message }, 500);
  if (!owner.data) return json({ error: "vehicle not found" }, 404);
  const { data, error } = await db
    .from("telemetry_samples")
    .select("speed_kph, rpm, battery_v, coolant_c, fuel_pct, throttle_pct, tire_pressure_psi, gear, recorded_at")
    .eq("vehicle_id", vehicleId)
    .order("recorded_at", { ascending: false })
    .limit(limit);
  if (error) return json({ error: error.message }, 500);
  return json({ data });
}

const num = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
};

async function postTelemetry({ db, user, vehicleId, req }: Ctx) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ error: "invalid body" }, 400);
  const owner = await db.from("vehicles").select("id").eq("id", vehicleId).eq("user_id", user.id).maybeSingle();
  if (owner.error) return json({ error: owner.error.message }, 500);
  if (!owner.data) return json({ error: "vehicle not found" }, 404);
  const sample = {
    vehicle_id: vehicleId,
    speed_kph: num(body.speed_kph, 0, 400, 0),
    rpm: Math.round(num(body.rpm, 0, 12000, 0)),
    battery_v: num(body.battery_v, 0, 24, 12),
    coolant_c: num(body.coolant_c, -40, 150, 20),
    fuel_pct: num(body.fuel_pct, 0, 100, 100),
    throttle_pct: num(body.throttle_pct, 0, 100, 0),
    tire_pressure_psi: num(body.tire_pressure_psi, 0, 80, 32),
    gear: Math.round(num(body.gear, -1, 8, 0)),
  };
  const { data, error } = await db.from("telemetry_samples").insert(sample).select().single();
  if (error) return json({ error: error.message }, 500);
  return json({ data }, 201);
}

async function getDiagnostics({ db, user, vehicleId }: Ctx) {
  const owner = await db.from("vehicles").select("id").eq("id", vehicleId).eq("user_id", user.id).maybeSingle();
  if (owner.error) return json({ error: owner.error.message }, 500);
  if (!owner.data) return json({ error: "vehicle not found" }, 404);
  const { data, error } = await db
    .from("diagnostics")
    .select("id, code, title, severity, module, status, created_at")
    .eq("vehicle_id", vehicleId)
    .order("created_at", { ascending: false });
  if (error) return json({ error: error.message }, 500);
  return json({ data });
}

async function clearDtc({ db, user, vehicleId, params }: Ctx) {
  const dtcId = params[1];
  const owner = await db.from("vehicles").select("id").eq("id", vehicleId).eq("user_id", user.id).maybeSingle();
  if (owner.error) return json({ error: owner.error.message }, 500);
  if (!owner.data) return json({ error: "vehicle not found" }, 404);
  const { data, error } = await db
    .from("diagnostics")
    .update({ status: "cleared" })
    .eq("id", dtcId)
    .eq("vehicle_id", vehicleId)
    .eq("status", "active")
    .select()
    .maybeSingle();
  if (error) return json({ error: error.message }, 500);
  if (!data) return json({ error: "diagnostic not found or already cleared" }, 404);
  return json({ data });
}

async function getEvents({ db, user, vehicleId, req }: Ctx) {
  const url = new URL(req.url);
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") ?? "100", 10) || 100, 1), 500);
  const owner = await db.from("vehicles").select("id").eq("id", vehicleId).eq("user_id", user.id).maybeSingle();
  if (owner.error) return json({ error: owner.error.message }, 500);
  if (!owner.data) return json({ error: "vehicle not found" }, 404);
  const { data, error } = await db
    .from("system_events")
    .select("id, level, source, message, created_at")
    .eq("vehicle_id", vehicleId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) return json({ error: error.message }, 500);
  return json({ data });
}

async function getStats({ db, user }: Ctx) {
  const { data: vehicles, error } = await db
    .from("vehicles")
    .select("id, name, model, odometer_km")
    .eq("user_id", user.id);
  if (error) return json({ error: error.message }, 500);
  const result = [];
  for (const v of vehicles ?? []) {
    const [tel, dtc, evt] = await Promise.all([
      db.from("telemetry_samples").select("speed_kph, recorded_at").eq("vehicle_id", v.id).order("recorded_at", { ascending: false }).limit(1).maybeSingle(),
      db.from("diagnostics").select("id", { count: "exact", head: true }).eq("vehicle_id", v.id).eq("status", "active"),
      db.from("system_events").select("id", { count: "exact", head: true }).eq("vehicle_id", v.id),
    ]);
    result.push({
      vehicle_id: v.id,
      name: v.name,
      model: v.model,
      odometer_km: v.odometer_km,
      active_faults: dtc.count ?? 0,
      total_events: evt.count ?? 0,
      last_sample_at: tel.data?.recorded_at ?? null,
    });
  }
  return json({ data: result });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "missing bearer token" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? Deno.env.get("VITE_SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("VITE_SUPABASE_ANON_KEY") ?? "";
    if (!supabaseUrl || !anonKey) return json({ error: "server not configured" }, 500);

    const db = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: authError } = await db.auth.getUser(token);
    if (authError || !userData?.user) return json({ error: "unauthorized" }, 401);
    const user = { id: userData.user.id, email: userData.user.email ?? undefined };

    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/api\/?/, "").replace(/\/+$/, "");
    const method = req.method.toUpperCase();

    for (const route of routes) {
      const match = path.match(route.pattern);
      if (match && route.method === method) {
        return await route.handler({ req, user, db, vehicleId: match[1], params: match.slice(1) }, match.slice(1));
      }
    }
    return json({ error: `no route: ${method} /${path}` }, 404);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "internal error" }, 500);
  }
});
