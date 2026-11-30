import { supabase, isDbConfigured } from './db.js';
import {
  canReceive,
  canCollect,
  canDecideCod,
  normalizeFlat,
  genTrackingId,
  type ParcelRow,
  type ParcelEventRow,
  type PaymentType,
} from './types.js';

/** Application-level error with a stable code for MCP tool responses. */
export class OpError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'OpError';
  }
}

function assertConfigured() {
  if (!isDbConfigured()) {
    throw new OpError('db_not_configured', 'MCP server database is not configured.');
  }
}

async function logEvent(
  parcel_id: string,
  event_type: string,
  actor: 'guard' | 'resident' | 'system',
  detail?: string
): Promise<void> {
  const { error } = await supabase
    .from('parcel_events')
    .insert({ parcel_id, event_type, actor, detail: detail ?? null });
  if (error) console.error('parcel_events insert failed:', error.message);
}

async function getParcelByTracking(tracking_id: string): Promise<ParcelRow> {
  const { data, error } = await supabase
    .from('parcels')
    .select()
    .eq('tracking_id', tracking_id.trim().toUpperCase())
    .maybeSingle();
  if (error) throw new OpError('db_error', error.message);
  if (!data) throw new OpError('not_found', `No parcel found with tracking ID ${tracking_id}.`);
  return data as ParcelRow;
}

/** TOOL 1: create_parcel */
export async function createParcel(input: {
  flat_number: string;
  courier_name: string;
  payment_type: PaymentType;
  cod_amount?: number | null;
  notes?: string | null;
}): Promise<ParcelRow> {
  const flat_number = normalizeFlat(input.flat_number);
  if (!flat_number) throw new OpError('invalid_input', 'flat_number is required.');
  if (!input.courier_name?.trim())
    throw new OpError('invalid_input', 'courier_name is required.');

  const isCod = input.payment_type === 'cod';
  if (input.payment_type !== 'prepaid' && input.payment_type !== 'cod')
    throw new OpError('invalid_input', 'payment_type must be "prepaid" or "cod".');
  if (isCod) {
    const amt = Number(input.cod_amount);
    if (!Number.isFinite(amt) || amt <= 0)
      throw new OpError('invalid_input', 'cod_amount must be a positive number for COD parcels.');
  }

  assertConfigured();

  // Look up apartment (optional).
  const { data: apt } = await supabase
    .from('apartments')
    .select('id')
    .eq('flat_number', flat_number)
    .maybeSingle();

  const tracking_id = genTrackingId();
  const row = {
    tracking_id,
    apartment_id: apt?.id ?? null,
    flat_number,
    courier_name: input.courier_name.trim(),
    payment_type: input.payment_type,
    cod_amount: isCod ? Number(input.cod_amount) : null,
    notes: input.notes?.trim() || null,
    approval_status: isCod ? 'pending' : 'not_required',
    parcel_status: isCod ? 'awaiting_approval' : 'registered',
  };

  const { data, error } = await supabase.from('parcels').insert(row).select().single();
  if (error) throw new OpError('db_error', error.message);
  const parcel = data as ParcelRow;

  await logEvent(parcel.id, 'registered', 'guard', 'Parcel registered via MCP');
  return parcel;
}

/** TOOL 2: approve_cod_parcel */
export async function approveCodParcel(input: {
  tracking_id: string;
  approve: boolean;
}): Promise<ParcelRow> {
  assertConfigured();
  const p = await getParcelByTracking(input.tracking_id);
  if (!canDecideCod(p))
    throw new OpError(
      'invalid_state',
      'This COD parcel is not awaiting approval (already handled or not COD).'
    );

  const approval_status = input.approve ? 'approved' : 'rejected';
  const parcel_status = input.approve ? 'approved' : 'rejected';
  const { data, error } = await supabase
    .from('parcels')
    .update({ approval_status, parcel_status, approved_at: new Date().toISOString() })
    .eq('id', p.id)
    .select()
    .single();
  if (error) throw new OpError('db_error', error.message);

  await logEvent(
    p.id,
    input.approve ? 'approved' : 'rejected',
    'resident',
    input.approve ? 'COD parcel approved via MCP' : 'COD parcel rejected via MCP'
  );
  return data as ParcelRow;
}

/** TOOL 3: confirm_parcel_handover */
export async function confirmParcelHandover(input: { tracking_id: string }): Promise<ParcelRow> {
  assertConfigured();
  const p = await getParcelByTracking(input.tracking_id);
  if (!canReceive(p)) {
    if (p.parcel_status === 'received' || p.parcel_status === 'collected')
      throw new OpError('already_received', 'Parcel has already been received.');
    if (p.parcel_status === 'rejected')
      throw new OpError('rejected_cannot_receive', 'Rejected COD parcels cannot be received.');
    if (p.payment_type === 'cod' && p.approval_status !== 'approved')
      throw new OpError('not_approved', 'COD parcel must be approved by the resident before receipt.');
    throw new OpError('invalid_state', `Cannot receive a parcel in status "${p.parcel_status}".`);
  }

  const { data, error } = await supabase
    .from('parcels')
    .update({ parcel_status: 'received', received_at: new Date().toISOString() })
    .eq('id', p.id)
    .select()
    .single();
  if (error) throw new OpError('db_error', error.message);

  await logEvent(p.id, 'received', 'guard', 'Physical receipt confirmed by guard via MCP');
  return data as ParcelRow;
}

/** TOOL 4: track_parcel */
export async function trackParcel(input: { tracking_id: string }): Promise<ParcelRow | null> {
  assertConfigured();
  const { data, error } = await supabase
    .from('parcels')
    .select()
    .eq('tracking_id', input.tracking_id.trim().toUpperCase())
    .maybeSingle();
  if (error) throw new OpError('db_error', error.message);
  return (data as ParcelRow) ?? null;
}

/** TOOL 5: collect_parcel */
export async function collectParcel(input: { tracking_id: string }): Promise<ParcelRow> {
  assertConfigured();
  const p = await getParcelByTracking(input.tracking_id);
  if (p.parcel_status === 'collected')
    throw new OpError('duplicate_collection', 'This parcel has already been collected.');
  if (!canCollect(p))
    throw new OpError('invalid_state', 'Parcel must be received by the guard before collection.');

  const { data, error } = await supabase
    .from('parcels')
    .update({ parcel_status: 'collected', collected_at: new Date().toISOString() })
    .eq('id', p.id)
    .select()
    .single();
  if (error) throw new OpError('db_error', error.message);

  await logEvent(p.id, 'collected', 'resident', 'Parcel collected by resident via MCP');
  return data as ParcelRow;
}

/** TOOL 6: get_parcel_history */
export async function getParcelHistory(input: { tracking_id: string }): Promise<ParcelEventRow[]> {
  assertConfigured();
  const p = await getParcelByTracking(input.tracking_id);
  const { data, error } = await supabase
    .from('parcel_events')
    .select()
    .eq('parcel_id', p.id)
    .order('created_at', { ascending: true });
  if (error) throw new OpError('db_error', error.message);
  return (data as ParcelEventRow[]) ?? [];
}

export { getParcelByTracking };
