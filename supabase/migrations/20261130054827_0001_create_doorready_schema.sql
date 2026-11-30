/*
# DoorReady — Parcel management schema for Indian apartment communities

## Purpose
DoorReady is a voice-first parcel delivery coordinator. Security guards register
courier deliveries, residents approve COD parcels, guards confirm physical receipt,
and residents confirm collection. This migration creates the persistent data model
and seeds demo apartments + parcels.

## New Tables

1. `apartments`
   - `id` (uuid, PK) — apartment/flat identifier.
   - `block` (text, NOT NULL) — block/tower letter, e.g. "A", "B".
   - `flat_number` (text, NOT NULL) — full flat number, e.g. "A-203".
   - `resident_name` (text, NOT NULL) — resident display name.
   - `phone` (text) — optional resident phone.
   - `created_at` (timestamptz, default now()).
   - Unique constraint on `flat_number`.

2. `parcels`
   - `id` (uuid, PK).
   - `tracking_id` (text, UNIQUE, NOT NULL) — human-readable tracking ID like "DR-XXXXXX".
   - `apartment_id` (uuid, FK -> apartments.id ON DELETE CASCADE).
   - `flat_number` (text, NOT NULL) — denormalized for quick display/query.
   - `courier_name` (text, NOT NULL) — e.g. "Delhivery".
   - `payment_type` (text, NOT NULL) — CHECK in ('prepaid','cod').
   - `cod_amount` (numeric(10,2), NULL) — required when payment_type='cod', must be > 0.
   - `notes` (text) — optional parcel description.
   - `approval_status` (text, NOT NULL, default 'not_required') — CHECK in
     ('not_required','pending','approved','rejected'). Prepaid parcels default to
     'not_required'; COD parcels start 'pending'.
   - `parcel_status` (text, NOT NULL, default 'registered') — CHECK in
     ('registered','awaiting_approval','approved','received','rejected','collected').
     Lifecycle:
       registered -> (cod) awaiting_approval -> approved -> received -> collected
                              \-> rejected (terminal)
       registered -> (prepaid) received -> collected
   - `created_at` (timestamptz, default now()) — registration time.
   - `approved_at` (timestamptz) — resident approval/rejection time.
   - `received_at` (timestamptz) — guard physical receipt time.
   - `collected_at` (timestamptz) — resident collection time.

3. `parcel_events`
   - `id` (uuid, PK).
   - `parcel_id` (uuid, FK -> parcels.id ON DELETE CASCADE).
   - `event_type` (text, NOT NULL) — e.g. 'registered','approved','rejected',
     'received','collected'.
   - `actor` (text, NOT NULL) — who performed it: 'guard','resident','system'.
   - `detail` (text) — optional human-readable detail.
   - `created_at` (timestamptz, default now()).

## Indexes
- `parcels_tracking_id_idx` UNIQUE on `parcels.tracking_id` (covered by unique constraint).
- `parcels_flat_number_idx` on `parcels.flat_number` (resident lookup by flat).
- `parcels_status_idx` on `parcels.parcel_status`.
- `parcels_apartment_id_idx` on `parcels.apartment_id`.
- `parcel_events_parcel_id_idx` on `parcel_events.parcel_id`.

## Security
- This is a no-auth demo prototype (Guard/Resident switch is explicitly demo mode,
  not real authentication). Therefore policies use `TO anon, authenticated` with
  `USING (true)` / `WITH CHECK (true)` because the data is intentionally shared
  across the demo.
- RLS enabled on all three tables.
- Grants: full CRUD to `anon, authenticated` on all tables so the anon-key frontend
  can operate. `service_role` granted for the MCP server (uses service role key).

## Constraints
- `parcels_cod_amount_check`: cod_amount > 0 when payment_type='cod'.
- CHECK constraints on approval_status and parcel_status enumerations.

## Seed data
- Apartments: B-1204 (Rajesh Kumar), A-203 (Priya Sharma).
- One prepaid parcel for B-1204 (Flipkart, prepaid, status 'registered' → can be
  confirmed received then collected).
- One pending COD parcel for A-203 (Amazon, ₹899, awaiting resident approval).

## Important notes
1. No auth.users references — single-tenant demo, no sign-in.
2. Seeded parcels use fixed tracking IDs ('DR-DEMO1','DR-DEMO2') so the demo flow
   is deterministic and the README can reference them.
3. Safe to re-run: uses IF NOT EXISTS and DROP POLICY IF EXISTS before each policy.
*/

-- ============================ apartments ============================
CREATE TABLE IF NOT EXISTS apartments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  block text NOT NULL,
  flat_number text NOT NULL,
  resident_name text NOT NULL,
  phone text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT apartments_flat_number_unique UNIQUE (flat_number)
);

ALTER TABLE apartments ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON apartments TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON apartments TO service_role;

DROP POLICY IF EXISTS "anon_select_apartments" ON apartments;
CREATE POLICY "anon_select_apartments" ON apartments FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_apartments" ON apartments;
CREATE POLICY "anon_insert_apartments" ON apartments FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_apartments" ON apartments;
CREATE POLICY "anon_update_apartments" ON apartments FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_apartments" ON apartments;
CREATE POLICY "anon_delete_apartments" ON apartments FOR DELETE
TO anon, authenticated USING (true);

-- ============================ parcels ============================
CREATE TABLE IF NOT EXISTS parcels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tracking_id text UNIQUE NOT NULL,
  apartment_id uuid REFERENCES apartments(id) ON DELETE CASCADE,
  flat_number text NOT NULL,
  courier_name text NOT NULL,
  payment_type text NOT NULL CHECK (payment_type IN ('prepaid','cod')),
  cod_amount numeric(10,2) CHECK (payment_type <> 'cod' OR cod_amount > 0),
  notes text,
  approval_status text NOT NULL DEFAULT 'not_required'
    CHECK (approval_status IN ('not_required','pending','approved','rejected')),
  parcel_status text NOT NULL DEFAULT 'registered'
    CHECK (parcel_status IN ('registered','awaiting_approval','approved','received','rejected','collected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  received_at timestamptz,
  collected_at timestamptz
);

ALTER TABLE parcels ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON parcels TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON parcels TO service_role;

DROP POLICY IF EXISTS "anon_select_parcels" ON parcels;
CREATE POLICY "anon_select_parcels" ON parcels FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_parcels" ON parcels;
CREATE POLICY "anon_insert_parcels" ON parcels FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_parcels" ON parcels;
CREATE POLICY "anon_update_parcels" ON parcels FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_parcels" ON parcels;
CREATE POLICY "anon_delete_parcels" ON parcels FOR DELETE
TO anon, authenticated USING (true);

CREATE INDEX IF NOT EXISTS parcels_flat_number_idx ON parcels (flat_number);
CREATE INDEX IF NOT EXISTS parcels_status_idx ON parcels (parcel_status);
CREATE INDEX IF NOT EXISTS parcels_apartment_id_idx ON parcels (apartment_id);

-- ============================ parcel_events ============================
CREATE TABLE IF NOT EXISTS parcel_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parcel_id uuid NOT NULL REFERENCES parcels(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  actor text NOT NULL CHECK (actor IN ('guard','resident','system')),
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE parcel_events ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON parcel_events TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON parcel_events TO service_role;

DROP POLICY IF EXISTS "anon_select_parcel_events" ON parcel_events;
CREATE POLICY "anon_select_parcel_events" ON parcel_events FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_parcel_events" ON parcel_events;
CREATE POLICY "anon_insert_parcel_events" ON parcel_events FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_parcel_events" ON parcel_events;
CREATE POLICY "anon_update_parcel_events" ON parcel_events FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_parcel_events" ON parcel_events;
CREATE POLICY "anon_delete_parcel_events" ON parcel_events FOR DELETE
TO anon, authenticated USING (true);

CREATE INDEX IF NOT EXISTS parcel_events_parcel_id_idx ON parcel_events (parcel_id);

-- ============================ seed data ============================
INSERT INTO apartments (block, flat_number, resident_name, phone)
VALUES
  ('B', 'B-1204', 'Rajesh Kumar', '9876543210'),
  ('A', 'A-203', 'Priya Sharma', '9123456780')
ON CONFLICT (flat_number) DO NOTHING;

-- Prepaid parcel for B-1204 (ready to be received then collected)
INSERT INTO parcels (
  tracking_id, apartment_id, flat_number, courier_name,
  payment_type, approval_status, parcel_status, notes
)
SELECT 'DR-DEMO1', a.id, a.flat_number, 'Flipkart',
       'prepaid', 'not_required', 'registered', 'Wireless earbuds'
FROM apartments a
WHERE a.flat_number = 'B-1204'
ON CONFLICT (tracking_id) DO NOTHING;

INSERT INTO parcel_events (parcel_id, event_type, actor, detail)
SELECT p.id, 'registered', 'guard', 'Parcel registered by security guard'
FROM parcels p WHERE p.tracking_id = 'DR-DEMO1'
ON CONFLICT DO NOTHING;

-- Pending COD parcel for A-203 (awaiting resident approval, ₹899)
INSERT INTO parcels (
  tracking_id, apartment_id, flat_number, courier_name,
  payment_type, cod_amount, approval_status, parcel_status, notes
)
SELECT 'DR-DEMO2', a.id, a.flat_number, 'Amazon',
       'cod', 899.00, 'pending', 'awaiting_approval', 'Coffee maker'
FROM apartments a
WHERE a.flat_number = 'A-203'
ON CONFLICT (tracking_id) DO NOTHING;

INSERT INTO parcel_events (parcel_id, event_type, actor, detail)
SELECT p.id, 'registered', 'guard', 'COD parcel registered by security guard'
FROM parcels p WHERE p.tracking_id = 'DR-DEMO2'
ON CONFLICT DO NOTHING;
