import express from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import {
  createParcel,
  approveCodParcel,
  confirmParcelHandover,
  trackParcel,
  collectParcel,
  getParcelHistory,
  OpError,
} from './operations.js';
import { isDbConfigured } from './db.js';
import type { ParcelRow, ParcelEventRow } from './types.js';

/**
 * DoorReady MCP server — Streamable HTTP transport on /mcp.
 *
 * Security:
 *  - Bearer token auth via MCP_BEARER_TOKEN env var (required).
 *  - HTTP Origin validation via MCP_ALLOWED_ORIGINS (comma-separated), when set.
 *  - Supabase service-role key is server-side only; never sent to clients.
 */

const PORT = parseInt(process.env.MCP_PORT ?? '8787', 10);
const BEARER_TOKEN = process.env.MCP_BEARER_TOKEN;
const ALLOWED_ORIGINS = (process.env.MCP_ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

if (!BEARER_TOKEN) {
  console.error('DoorReady MCP: MCP_BEARER_TOKEN environment variable is required.');
  console.error('Set it to a secret string, e.g. MCP_BEARER_TOKEN=changeme-secret');
  process.exit(1);
}

function publicParcel(p: ParcelRow) {
  return {
    id: p.id,
    tracking_id: p.tracking_id,
    flat_number: p.flat_number,
    courier_name: p.courier_name,
    payment_type: p.payment_type,
    cod_amount: p.cod_amount !== null ? Number(p.cod_amount) : null,
    notes: p.notes,
    approval_status: p.approval_status,
    parcel_status: p.parcel_status,
    created_at: p.created_at,
    approved_at: p.approved_at,
    received_at: p.received_at,
    collected_at: p.collected_at,
  };
}

function publicEvent(e: ParcelEventRow) {
  return {
    id: e.id,
    event_type: e.event_type,
    actor: e.actor,
    detail: e.detail,
    created_at: e.created_at,
  };
}

function buildServer(): McpServer {
  const server = new McpServer({
    name: 'doorready-mcp',
    version: '1.0.0',
  });

  // Tool 1: create_parcel
  server.tool(
    'create_parcel',
    'Register a new parcel with flat number, courier, and payment details. ' +
      'Prepaid parcels go to "registered"; COD parcels go to "awaiting_approval".',
    {
      flat_number: z.string().min(1).describe('Resident flat number, e.g. "B-1204"'),
      courier_name: z.string().min(1).describe('Courier company name, e.g. "Delhivery"'),
      payment_type: z.enum(['prepaid', 'cod']).describe('Payment type'),
      cod_amount: z
        .number()
        .positive()
        .nullable()
        .optional()
        .describe('COD amount in rupees. Required when payment_type is "cod".'),
      notes: z.string().nullable().optional().describe('Optional parcel description'),
    },
    async (args) => {
      try {
        const p = await createParcel(args);
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify(
                { ok: true, parcel: publicParcel(p) },
                null,
                2
              ),
            },
          ],
        };
      } catch (e) {
        return errorContent(e);
      }
    }
  );

  // Tool 2: approve_cod_parcel
  server.tool(
    'approve_cod_parcel',
    'Approve or reject a pending COD parcel. Rejected parcels cannot be received by the guard.',
    {
      tracking_id: z.string().min(1).describe('Parcel tracking ID, e.g. "DR-DEMO2"'),
      approve: z.boolean().describe('true to approve, false to reject'),
    },
    async (args) => {
      try {
        const p = await approveCodParcel(args);
        return {
          content: [
            { type: 'text' as const, text: JSON.stringify({ ok: true, parcel: publicParcel(p) }, null, 2) },
          ],
        };
      } catch (e) {
        return errorContent(e);
      }
    }
  );

  // Tool 3: confirm_parcel_handover
  server.tool(
    'confirm_parcel_handover',
    'Confirm physical parcel receipt by the guard. Requires prepaid "registered" or COD "approved".',
    {
      tracking_id: z.string().min(1).describe('Parcel tracking ID'),
    },
    async (args) => {
      try {
        const p = await confirmParcelHandover(args);
        return {
          content: [
            { type: 'text' as const, text: JSON.stringify({ ok: true, parcel: publicParcel(p) }, null, 2) },
          ],
        };
      } catch (e) {
        return errorContent(e);
      }
    }
  );

  // Tool 4: track_parcel
  server.tool(
    'track_parcel',
    'Retrieve the current status of a parcel by its tracking ID.',
    {
      tracking_id: z.string().min(1).describe('Parcel tracking ID'),
    },
    async (args) => {
      try {
        const p = await trackParcel(args);
        if (!p) {
          return {
            content: [{ type: 'text' as const, text: JSON.stringify({ ok: false, error: 'not_found' }) }],
            isError: true,
          };
        }
        return {
          content: [{ type: 'text' as const, text: JSON.stringify({ ok: true, parcel: publicParcel(p) }, null, 2) }],
        };
      } catch (e) {
        return errorContent(e);
      }
    }
  );

  // Tool 5: collect_parcel
  server.tool(
    'collect_parcel',
    'Confirm resident collection of a received parcel. Prevents duplicate collection.',
    {
      tracking_id: z.string().min(1).describe('Parcel tracking ID'),
    },
    async (args) => {
      try {
        const p = await collectParcel(args);
        return {
          content: [
            { type: 'text' as const, text: JSON.stringify({ ok: true, parcel: publicParcel(p) }, null, 2) },
          ],
        };
      } catch (e) {
        return errorContent(e);
      }
    }
  );

  // Tool 6: get_parcel_history
  server.tool(
    'get_parcel_history',
    'Retrieve the event history for a parcel by tracking ID.',
    {
      tracking_id: z.string().min(1).describe('Parcel tracking ID'),
    },
    async (args) => {
      try {
        const events = await getParcelHistory(args);
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify(
                { ok: true, events: events.map(publicEvent) },
                null,
                2
              ),
            },
          ],
        };
      } catch (e) {
        return errorContent(e);
      }
    }
  );

  return server;
}

function errorContent(e: unknown) {
  const code = e instanceof OpError ? e.code : 'internal_error';
  const message = e instanceof Error ? e.message : 'Unknown error';
  return {
    content: [
      { type: 'text' as const, text: JSON.stringify({ ok: false, error: code, message }) },
    ],
    isError: true,
  };
}

const app = express();
app.use(express.json());

// --- Security middleware ---------------------------------------------------

function authAndOrigin(req: express.Request, res: express.Response): boolean {
  // Origin validation (when an allowlist is configured).
  if (ALLOWED_ORIGINS.length > 0) {
    const origin = req.headers.origin;
    if (!origin || !ALLOWED_ORIGINS.includes(origin)) {
      res.status(403).json({ error: 'forbidden_origin' });
      return false;
    }
  }

  // Bearer token auth.
  const auth = req.headers.authorization ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token || token !== BEARER_TOKEN) {
    res.status(401).json({ error: 'unauthorized' });
    return false;
  }
  return true;
}

// --- /mcp endpoint ---------------------------------------------------------

app.post('/mcp', async (req, res) => {
  if (!authAndOrigin(req, res)) return;

  if (!isDbConfigured()) {
    res.status(503).json({ error: 'db_not_configured' });
    return;
  }

  try {
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    const server = buildServer();
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'MCP request failed';
    console.error('MCP /mcp error:', message);
    if (!res.headersSent) {
      res.status(500).json({ error: 'internal_error', message });
    }
  }
});

// Health check (no auth) for deployment probes.
app.get('/health', (_req, res) => {
  res.json({ ok: true, db: isDbConfigured(), tools: 6 });
});

app.listen(PORT, () => {
  console.log(`DoorReady MCP server listening on http://localhost:${PORT}/mcp`);
  console.log(`Health check at http://localhost:${PORT}/health`);
  if (!isDbConfigured()) {
    console.warn('WARNING: Supabase env vars not set — tools will return db_not_configured.');
  }
});

export { app, buildServer };
