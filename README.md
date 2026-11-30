# DoorReady — Voice Delivery Coordinator

A voice-first parcel management app for Indian apartment communities. Security guards register courier deliveries, residents approve Cash-on-Delivery (COD) parcels, guards confirm physical receipt, and residents confirm collection — all powered by multilingual voice input (English, Hindi, Telugu) and an MCP tool server.

Built as a hackathon-ready prototype demonstrating one complete, end-to-end parcel delivery workflow.

---

## Table of contents

1. [What it does](#what-it-does)
2. [Architecture](#architecture)
3. [Tech stack](#tech-stack)
4. [Project structure](#project-structure)
5. [Getting started (local)](#getting-started-local)
6. [Supabase setup](#supabase-setup)
7. [MCP server setup](#mcp-server-setup)
8. [Environment variables](#environment-variables)
9. [Core workflow](#core-workflow)
10. [Voice functionality](#voice-functionality)
11. [Database design](#database-design)
12. [Demo data & testing](#demo-data--testing)
13. [Tests](#tests)
14. [Deployment](#deployment)
15. [Known limitations](#known-limitations)

---

## What it does

DoorReady coordinates parcel delivery across three roles:

| Role | What they do |
|------|-------------|
| **Security guard** | Registers incoming parcels (flat, courier, prepaid/COD), confirms physical receipt |
| **Resident** | Approves or rejects COD parcels, tracks parcels, confirms collection |
| **Delivery partner** | Hands parcels to the guard (implicit in the workflow) |

The Guard/Resident switch in the header is a **demo mode toggle** — it is explicitly not real authentication. It lets you experience both sides of the workflow in one prototype.

### The complete workflow

```
Courier arrives
  → Guard registers parcel (flat, courier, prepaid/COD + amount)
  → Prepaid:  status = registered  → ready for guard receipt
  → COD:      status = awaiting_approval → resident must approve
  → Resident approves COD  → status = approved
  → Resident rejects COD  → status = rejected (terminal, cannot be received)
  → Guard confirms receipt → status = received
  → Resident confirms collection → status = collected
```

State transitions are enforced both in the database (CHECK constraints) and in the application layer (frontend + MCP server share the same rules).

---

## Architecture

```
┌─────────────────────────────┐     ┌──────────────────────────────┐
│   Frontend (React + Vite)   │     │   MCP Server (Node.js)       │
│   - Guard & Resident UI     │     │   - 6 tools on /mcp          │
│   - Voice input/output      │     │   - Bearer token auth         │
│   - Anon key (client-safe)  │     │   - Service role key (server) │
└──────────┬──────────────────┘     └──────────┬───────────────────┘
           │                                    │
           │  Supabase JS client                │  Supabase JS client
           │  (anon key, RLS-enforced)          │  (service role, bypasses RLS)
           ▼                                    ▼
┌────────────────────────────────────────────────────────────────┐
│                  Supabase PostgreSQL                            │
│  apartments · parcels · parcel_events                          │
│  RLS enabled · CRUD grants to anon + authenticated             │
└────────────────────────────────────────────────────────────────┘
```

The frontend talks to Supabase directly using the anon key (protected by RLS). The MCP server talks to the same database using the service-role key, so it can perform privileged state transitions on behalf of AI assistants. **The service-role key is never exposed to the browser.**

---

## Tech stack

**Frontend**
- React 18 + TypeScript
- Vite 7
- Tailwind CSS 3
- Lucide React (icons)
- Browser Web Speech API (recognition + synthesis)

**Backend (MCP server)**
- Node.js + TypeScript
- `@modelcontextprotocol/sdk` (official MCP TypeScript SDK)
- Streamable HTTP transport (`/mcp` endpoint)
- Express
- Zod (input validation)
- `@supabase/supabase-js`

**Database**
- Supabase PostgreSQL
- Row Level Security
- SQL migrations

---

## Project structure

```
.
├── src/                      # Frontend React app
│   ├── components/           # Reusable UI (Header, VoiceButton, Toast, etc.)
│   ├── lib/                  # supabase client, types, i18n, voice, api, app-context
│   ├── views/                # Dashboard, Guard & Resident screens
│   ├── App.tsx               # App shell + navigation
│   ├── main.tsx
│   └── index.css
├── mcp-server/               # Standalone MCP server
│   ├── src/
│   │   ├── index.ts          # Express + Streamable HTTP server on /mcp
│   │   ├── operations.ts     # 6 tool implementations + validation
│   │   ├── db.ts             # Lazy Supabase service-role client
│   │   └── types.ts          # Shared types + state-transition guards
│   ├── test/                 # Node test runner tests
│   ├── package.json
│   └── tsconfig.json
├── supabase/
│   └── migrations/           # SQL migration (applied via Supabase MCP tool)
├── public/
├── .env.example              # Frontend + MCP env var template
├── .gitignore
└── README.md
```

---

## Getting started (local)

### Prerequisites
- Node.js 18+
- A Supabase project (free tier works)
- A modern browser (Chrome/Edge recommended for voice features)

### 1. Frontend

```bash
git clone <your-repo-url>
cd doorready
npm install
cp .env.example .env
# Edit .env: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev
```

The app runs at `http://localhost:5173`.

### 2. Apply the database migration

The migration SQL lives at `supabase/migrations/`. Apply it through the Supabase Dashboard (SQL Editor) or the Supabase MCP `apply_migration` tool. See [Supabase setup](#supabase-setup) below.

### 3. MCP server

```bash
cd mcp-server
npm install
cp .env.example .env
# Edit .env: set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, MCP_BEARER_TOKEN
npm run build
npm start
```

The MCP server runs at `http://localhost:8787/mcp` with a health check at `/health`.

---

## Supabase setup

1. Create a new project at [supabase.com](https://supabase.com).
2. Open **Project Settings → API** and copy:
   - Project URL → `VITE_SUPABASE_URL` / `SUPABASE_URL`
   - anon public key → `VITE_SUPABASE_ANON_KEY`
   - service_role key → `SUPABASE_SERVICE_ROLE_KEY` (server only!)
3. Open **SQL Editor** and paste the contents of `supabase/migrations/20261130054827_0001_create_doorready_schema.sql`, then run it.
4. Verify the tables exist: `apartments`, `parcels`, `parcel_events`.

The migration creates all tables, enables RLS, grants anon + authenticated CRUD access (the app is a no-auth demo), adds CHECK constraints for safe state transitions, and seeds two demo parcels.

---

## MCP server setup

The MCP server exposes 6 tools over the Streamable HTTP transport at `/mcp`:

| Tool | Description |
|------|-------------|
| `create_parcel` | Register a parcel with flat, courier, and payment details |
| `approve_cod_parcel` | Approve or reject a pending COD parcel |
| `confirm_parcel_handover` | Confirm physical receipt by the guard (requires approval for COD) |
| `track_parcel` | Retrieve parcel status by tracking ID |
| `collect_parcel` | Confirm resident collection (prevents duplicates) |
| `get_parcel_history` | Retrieve the event log for a parcel |

### Security

- **Bearer token auth**: Every request must include `Authorization: Bearer <MCP_BEARER_TOKEN>`. Without it, the server returns 401.
- **Origin validation**: If `MCP_ALLOWED_ORIGINS` is set, only requests from those origins are accepted.
- **Service-role key isolation**: The Supabase service-role key lives only in the server's environment — it is never sent to the frontend or included in responses.
- **Input validation**: Every tool input is validated with Zod schemas before execution. State transitions are enforced with explicit guard functions.

### Connecting an MCP client

Configure your MCP client (e.g. Claude Desktop) with:

```json
{
  "mcpServers": {
    "doorready": {
      "url": "http://localhost:8787/mcp",
      "headers": {
        "Authorization": "Bearer <your-MCP_BEARER_TOKEN>"
      }
    }
  }
}
```

---

## Environment variables

### Frontend (`.env`)

| Variable | Description |
|----------|-------------|
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon public key (client-safe) |

### MCP server (`mcp-server/.env`)

| Variable | Description |
|----------|-------------|
| `SUPABASE_URL` | Same Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role key (server only, bypasses RLS) |
| `MCP_BEARER_TOKEN` | Secret token clients must send for auth |
| `MCP_ALLOWED_ORIGINS` | Comma-separated allowed origins (optional) |
| `MCP_PORT` | Server port (default 8787) |

See `.env.example` and `mcp-server/.env.example` for templates.

---

## Core workflow (end-to-end demo)

### A. Prepaid delivery

1. **Guard mode → Register Parcel**: enter flat `B-1204`, courier `Flipkart`, select Prepaid, Register.
   - A new tracking ID (e.g. `DR-AB3XK9`) is generated. Status: `registered`.
2. **Guard mode → Guard Receipt**: find the prepaid parcel, click **Confirm Receipt**. Status: `received`.
3. **Resident mode → My Parcels**: enter flat `B-1204`, find the received parcel, click **Confirm Collection**. Status: `collected`.

### B. COD approval (accepted)

1. **Guard mode → Register Parcel**: flat `A-203`, courier `Amazon`, COD, amount `899`. Status: `awaiting_approval`.
   - (Or use the seeded demo parcel `DR-DEMO2`.)
2. **Resident mode → My Parcels**: enter `A-203`, find the pending COD parcel, click **Approve**. Status: `approved`.
3. **Guard mode → Guard Receipt**: confirm receipt. Status: `received`.
4. **Resident mode → Collection**: enter the tracking ID, confirm collection. Status: `collected`.

### C. COD rejection

1. Follow step B1, then in **Resident mode → My Parcels**, click **Reject**. Status: `rejected`.
2. The parcel **cannot** be received by the guard — the **Confirm Receipt** button will not appear, and the MCP `confirm_parcel_handover` tool returns a `rejected_cannot_receive` error.

### D. Duplicate collection prevention

1. Collect any parcel (prepaid or COD).
2. Try collecting it again — the UI shows "already collected" and the MCP `collect_parcel` tool returns a `duplicate_collection` error.

---

## Voice functionality

DoorReady uses the browser's Web Speech API for real voice input and output — not animation.

- **Speech recognition** (`SpeechRecognition` / `webkitSpeechRecognition`): tap any microphone button next to a text field to speak. The recognized text fills the field and is fully editable before submission.
- **Speech synthesis** (`speechSynthesis`): after key actions (register, approve, track, collect), the app speaks a confirmation in the selected language.
- **Three languages**: English, Hindi, Telugu — selectable from the header. Recognition uses `en-IN`, `hi-IN`, `te-IN` locales.
- **Fallbacks**: every voice field has an editable text input. If speech recognition is unsupported (e.g. Firefox), the mic button is disabled with a clear message and text entry still works.
- **Graceful handling**: unclear or missing speech shows a "please repeat" message. The app never invents flat numbers, amounts, or approvals — it asks the user to repeat.

**Voice connects to real actions**: the recognized text populates the same form fields that drive database writes. The microphone icon is never decorative.

### Browser support

| Browser | Recognition | Synthesis |
|---------|------------|-----------|
| Chrome / Edge | ✅ | ✅ |
| Safari | ✅ (limited) | ✅ |
| Firefox | ❌ (text fallback) | ✅ |

---

## Database design

### `apartments`

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | |
| `block` | text | Block/tower letter |
| `flat_number` | text | Unique, e.g. `B-1204` |
| `resident_name` | text | |
| `phone` | text | Optional |
| `created_at` | timestamptz | |

### `parcels`

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | |
| `tracking_id` | text | Unique, `DR-XXXXXX` format |
| `apartment_id` | uuid FK | → `apartments.id` (nullable) |
| `flat_number` | text | Denormalized for quick lookup |
| `courier_name` | text | |
| `payment_type` | text | `prepaid` or `cod` (CHECK) |
| `cod_amount` | numeric(10,2) | Required for COD, must be > 0 (CHECK) |
| `notes` | text | Optional |
| `approval_status` | text | `not_required` / `pending` / `approved` / `rejected` |
| `parcel_status` | text | `registered` / `awaiting_approval` / `approved` / `received` / `rejected` / `collected` |
| `created_at` | timestamptz | |
| `approved_at` | timestamptz | |
| `received_at` | timestamptz | |
| `collected_at` | timestamptz | |

### `parcel_events`

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | |
| `parcel_id` | uuid FK | → `parcels.id` ON DELETE CASCADE |
| `event_type` | text | `registered` / `approved` / `rejected` / `received` / `collected` |
| `actor` | text | `guard` / `resident` / `system` |
| `detail` | text | Human-readable description |
| `created_at` | timestamptz | |

### Constraints & RLS

- CHECK constraints enforce valid `payment_type`, `approval_status`, `parcel_status`, and `cod_amount > 0` for COD.
- RLS is enabled on all tables. Since this is a no-auth demo, policies allow `anon` + `authenticated` CRUD (the data is intentionally shared).
- The MCP server uses the service-role key, which bypasses RLS for privileged transitions.

---

## Demo data & testing

The migration seeds two demo flats and parcels:

| Tracking ID | Flat | Courier | Payment | Amount | Initial status |
|-------------|------|---------|---------|--------|----------------|
| `DR-DEMO1` | B-1204 | Flipkart | Prepaid | — | `registered` |
| `DR-DEMO2` | A-203 | Amazon | COD | ₹899 | `awaiting_approval` |

Use **Reset demo data** on the dashboard to restore them to their initial state at any time.

### Test scenarios

- ✅ Prepaid delivery (register → receive → collect)
- ✅ COD approval (register → approve → receive → collect)
- ✅ COD rejection (register → reject → cannot receive)
- ✅ Guard receipt confirmation
- ✅ Resident parcel tracking
- ✅ Parcel collection
- ✅ Duplicate collection prevention
- ✅ Receiving a parcel without approval (blocked)

---

## Tests

The MCP server includes unit tests for state transitions and input validation:

```bash
cd mcp-server
npm test
```

Tests cover:
- `normalizeFlat` formatting variants
- `genTrackingId` format
- `canDecideCod` — only pending COD parcels can be approved/rejected
- `canReceive` — prepaid must be `registered`; COD must be `approved`; rejected/blocked states
- `canCollect` — only `received` parcels can be collected
- Full happy-path transition guards (prepaid + COD)
- Full rejection path guards
- `createParcel` input validation (empty flat, empty courier, invalid payment type, non-positive COD amount)
- MCP tool DB-configured guards (operations reach the DB layer for valid input)

---

## Deployment

### Frontend

The frontend is a static SPA — deploy it anywhere that hosts static files:

```bash
npm run build
# Upload the dist/ folder to Vercel, Netlify, Cloudflare Pages, or any static host.
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as build-time environment variables on your hosting platform.

### MCP server

Deploy as a standalone Node.js service:

```bash
cd mcp-server
npm install --omit=dev
npm run build
# Set env vars: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, MCP_BEARER_TOKEN, MCP_PORT
node dist/index.js
```

For production, run behind HTTPS (use a reverse proxy like Nginx or Caddy, or deploy to a platform that provides TLS). The MCP server listens on plain HTTP — it must be wrapped in TLS by your deployment platform.

**Deployment checklist:**
- [ ] Set `MCP_BEARER_TOKEN` to a strong random secret
- [ ] Set `MCP_ALLOWED_ORIGINS` to your frontend's origin
- [ ] Ensure HTTPS terminates before the Node process
- [ ] Never expose `SUPABASE_SERVICE_ROLE_KEY` to the browser

---

## Known limitations

1. **No real authentication**: The Guard/Resident switch is a demo toggle, not a login system. Any visitor can act as either role. Production would need Supabase Auth with role-based access.
2. **Browser voice support varies**: Speech recognition works best in Chrome/Edge. Firefox and some mobile browsers don't support it — text fallback is always available.
3. **Single-community scope**: The schema is single-tenant (one apartment community). Multi-community would need an `org_id` column and updated RLS policies.
4. **No delivery partner app**: The delivery partner role is implicit (they hand parcels to the guard). A dedicated partner-facing surface is out of scope for this prototype.
5. **In-memory session per request**: The MCP server creates a fresh transport per request (`sessionIdGenerator: undefined`). For persistent sessions across requests, implement session management backed by a store.
6. **RLS is intentionally permissive**: Because the app has no auth, all rows are readable/writable by the anon key. This is appropriate for the demo but must be replaced with ownership-scoped policies before production.
7. **No real-time updates**: The UI refreshes on action, not via Supabase realtime subscriptions. Adding realtime would give guards instant notification of resident approvals.
