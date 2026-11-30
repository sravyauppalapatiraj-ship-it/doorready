# Project memory

## Product intent & audience

- Product name: **DoorReady** (branded as "Voice Delivery Coordinator" in project title)
- Voice-first parcel management app for **Indian apartment communities**
- Two user roles: **Security guards** (register/handover parcels) and **residents** (approve COD, collect parcels)
- Demo modes clearly marked; real usage assumes guard/resident personas
- Core workflow: parcel registration → COD approval/rejection → guard receipt confirmation → tracking → collection
- Demo data: two seeded parcels (Flat B-1204 prepaid, Flat A-203 COD ₹899 awaiting approval)

## Brand personality & voice

- Practical, trustworthy, resident-facing utility — not flashy
- Indian-localized: COD (cash-on-delivery) flow is first-class; currency in INR
- Voice-first but inclusive — always provides text fallbacks for non-voice users

## Visual design & UX direction

- Mobile-first React layout; dashboard as primary landing surface
- Guard and Resident modes surfaced distinctly from the dashboard
- Polished, production-quality UI (per global design instructions)
- Tailwind CSS for styling; Lucide React for icons
- Multilingual UI with three supported languages: English, Hindi, Telugu
- Voice interactions: Speech Recognition for input, Speech Synthesis for responses
- "Reset demo data" affordance on dashboard to restore seed state
- `@/` path alias used for all internal imports (maps to `src/`)

## Decisions, constraints & rationale

- **Supabase** chosen as persistence layer with RLS enabled
- Three tables: `apartments`, `parcels`, `parcel_events`
- CHECK constraints enforce safe parcel state transitions at the DB level
- **MCP server** is a standalone Node.js service at `/mcp` (separate from Vite frontend)
- Six MCP tools: `create_parcel`, `approve_cod_parcel`, `confirm_parcel_handover`, `track_parcel`, `collect_parcel`, `get_parcel_history`
- MCP server secured with: bearer-token auth, origin validation, Zod input validation, enforced state transitions
- Supabase **service-role key** used server-side only (never exposed to client)
- MCP server requires `MCP_BEARER_TOKEN` and service-role key in `mcp-server/.env`
- 17 tests in the suite; build and typecheck must pass
- No extra UI/icon packages installed beyond what the template provides

## Open questions & assumptions

- Production deployment targets and environment provisioning are not yet specified
- Real apartment onboarding flow (beyond seeded demo apartment) is unconfirmed
- Notification mechanism for residents (beyond in-app voice/text) is not defined
- Whether additional Indian languages beyond EN/HI/TE are needed in future