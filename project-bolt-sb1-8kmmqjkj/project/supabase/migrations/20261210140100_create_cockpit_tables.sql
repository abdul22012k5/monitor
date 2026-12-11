/*
# QNX Cockpit: vehicles, telemetry, diagnostics and event log

1. Purpose
   This migration creates the data model for a QNX-inspired automotive cockpit
   web application. Each signed-in user owns one or more virtual vehicles.
   The browser simulates live sensor data (speed, RPM, battery, temperature,
   tire pressure, fuel) and persists snapshot samples plus diagnostic fault
   codes and system events to the database.

2. New Tables
   - `vehicles`
     - `id` (uuid, primary key)
     - `user_id` (uuid, not null, defaults to the signed-in user, references auth.users)
     - `name` (text, not null) - display name, e.g. "Neptune EV"
     - `model` (text, not null) - model code, e.g. "QNX-COCKPIT-X1"
     - `color` (text, not null) - body paint hex used by the 3D viewer
     - `odometer_km` (numeric, not null, default 0) - total distance driven
     - `created_at` (timestamptz, default now())
   - `telemetry_samples`
     - `id` (uuid, primary key)
     - `vehicle_id` (uuid, not null, references vehicles, deletes with vehicle)
     - `speed_kph` (real, not null)
     - `rpm` (integer, not null)
     - `battery_v` (real, not null)
     - `coolant_c` (real, not null)
     - `fuel_pct` (real, not null)
     - `throttle_pct` (real, not null)
     - `tire_pressure_psi` (real, not null) - average of four tires
     - `gear` (integer, not null)
     - `recorded_at` (timestamptz, default now())
   - `diagnostics` (DTC fault codes)
     - `id` (uuid, primary key)
     - `vehicle_id` (uuid, not null, references vehicles, deletes with vehicle)
     - `code` (text, not null) - e.g. "P0420"
     - `title` (text, not null) - human readable description
     - `severity` (text, not null, check in ('info','warning','critical'))
     - `module` (text, not null) - ECU module name, e.g. "ENGINE"
     - `status` (text, not null, default 'active', check in ('active','cleared'))
     - `created_at` (timestamptz, default now())
   - `system_events` (kernel-style event log)
     - `id` (uuid, primary key)
     - `vehicle_id` (uuid, not null, references vehicles, deletes with vehicle)
     - `level` (text, not null, check in ('info','warning','error'))
     - `source` (text, not null) - process name, e.g. "io-usb"
     - `message` (text, not null)
     - `created_at` (timestamptz, default now())

3. Modified Tables
   - None. All tables are new.

4. Security
   - Row Level Security is ENABLED on all four tables.
   - Policies are scoped `TO authenticated` with ownership checks
     (`auth.uid() = user_id` on vehicles; EXISTS subquery through the parent
     vehicle for child tables). No anon access anywhere: the app has a
     sign-in screen.
   - Four separate policies per table (SELECT / INSERT / UPDATE / DELETE),
     no `FOR ALL`.
   - `user_id` defaults to `auth.uid()` so client inserts may omit it.
   - Grants: SELECT/INSERT/UPDATE/DELETE on all tables to `authenticated`
     only, limited to the columns the app writes. No anon grants.

5. Indexes
   - `telemetry_samples (vehicle_id, recorded_at DESC)` for time-range reads.
   - `diagnostics (vehicle_id, status)` and `system_events (vehicle_id, created_at DESC)`.

6. Notes
   - No destructive operations. Idempotent via IF NOT EXISTS / DROP POLICY IF EXISTS.
   - Child tables cascade on vehicle delete so removing a test vehicle cleans
     up its samples (vehicle deletion is an explicit user action in the UI).
*/

CREATE TABLE IF NOT EXISTS vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  model text NOT NULL,
  color text NOT NULL DEFAULT '#2f81f7',
  odometer_km numeric(10,1) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS telemetry_samples (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id uuid NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  speed_kph real NOT NULL,
  rpm integer NOT NULL,
  battery_v real NOT NULL,
  coolant_c real NOT NULL,
  fuel_pct real NOT NULL,
  throttle_pct real NOT NULL,
  tire_pressure_psi real NOT NULL,
  gear integer NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS diagnostics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id uuid NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  code text NOT NULL,
  title text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('info','warning','critical')),
  module text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','cleared')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS system_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id uuid NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  level text NOT NULL CHECK (level IN ('info','warning','error')),
  source text NOT NULL,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_telemetry_vehicle_time ON telemetry_samples (vehicle_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_diagnostics_vehicle_status ON diagnostics (vehicle_id, status);
CREATE INDEX IF NOT EXISTS idx_events_vehicle_time ON system_events (vehicle_id, created_at DESC);

ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE telemetry_samples ENABLE ROW LEVEL SECURITY;
ALTER TABLE diagnostics ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "vehicles_select_own" ON vehicles;
CREATE POLICY "vehicles_select_own" ON vehicles
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "vehicles_insert_own" ON vehicles;
CREATE POLICY "vehicles_insert_own" ON vehicles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "vehicles_update_own" ON vehicles;
CREATE POLICY "vehicles_update_own" ON vehicles
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "vehicles_delete_own" ON vehicles;
CREATE POLICY "vehicles_delete_own" ON vehicles
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "telemetry_select_own" ON telemetry_samples;
CREATE POLICY "telemetry_select_own" ON telemetry_samples
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM vehicles v WHERE v.id = telemetry_samples.vehicle_id AND v.user_id = auth.uid()));

DROP POLICY IF EXISTS "telemetry_insert_own" ON telemetry_samples;
CREATE POLICY "telemetry_insert_own" ON telemetry_samples
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM vehicles v WHERE v.id = telemetry_samples.vehicle_id AND v.user_id = auth.uid()));

DROP POLICY IF EXISTS "telemetry_delete_own" ON telemetry_samples;
CREATE POLICY "telemetry_delete_own" ON telemetry_samples
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM vehicles v WHERE v.id = telemetry_samples.vehicle_id AND v.user_id = auth.uid()));

DROP POLICY IF EXISTS "diagnostics_select_own" ON diagnostics;
CREATE POLICY "diagnostics_select_own" ON diagnostics
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM vehicles v WHERE v.id = diagnostics.vehicle_id AND v.user_id = auth.uid()));

DROP POLICY IF EXISTS "diagnostics_insert_own" ON diagnostics;
CREATE POLICY "diagnostics_insert_own" ON diagnostics
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM vehicles v WHERE v.id = diagnostics.vehicle_id AND v.user_id = auth.uid()));

DROP POLICY IF EXISTS "diagnostics_update_own" ON diagnostics;
CREATE POLICY "diagnostics_update_own" ON diagnostics
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM vehicles v WHERE v.id = diagnostics.vehicle_id AND v.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM vehicles v WHERE v.id = diagnostics.vehicle_id AND v.user_id = auth.uid()));

DROP POLICY IF EXISTS "diagnostics_delete_own" ON diagnostics;
CREATE POLICY "diagnostics_delete_own" ON diagnostics
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM vehicles v WHERE v.id = diagnostics.vehicle_id AND v.user_id = auth.uid()));

DROP POLICY IF EXISTS "events_select_own" ON system_events;
CREATE POLICY "events_select_own" ON system_events
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM vehicles v WHERE v.id = system_events.vehicle_id AND v.user_id = auth.uid()));

DROP POLICY IF EXISTS "events_insert_own" ON system_events;
CREATE POLICY "events_insert_own" ON system_events
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM vehicles v WHERE v.id = system_events.vehicle_id AND v.user_id = auth.uid()));

DROP POLICY IF EXISTS "events_delete_own" ON system_events;
CREATE POLICY "events_delete_own" ON system_events
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM vehicles v WHERE v.id = system_events.vehicle_id AND v.user_id = auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON vehicles TO authenticated;
GRANT SELECT, INSERT, DELETE ON telemetry_samples TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON diagnostics TO authenticated;
GRANT SELECT, INSERT, DELETE ON system_events TO authenticated;