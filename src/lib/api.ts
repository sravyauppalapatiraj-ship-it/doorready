import { supabase } from './supabase';
import type {
  Apartment,
  Parcel,
  ParcelEvent,
  PaymentType,
  ApprovalStatus,
  ParcelStatus,
} from './types';

export interface CreateParcelInput {
  flat_number: string;
  courier_name: string;
  payment_type: PaymentType;
  cod_amount?: number | null;
  notes?: string | null;
}

function genTrackingId(): string {
  // DR- + 6 uppercase alphanumeric chars. Collisions are extremely unlikely
  // for a demo; the unique constraint guards us regardless.
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `DR-${s}`;
}

function normalizeFlat(raw: string): string {
  const trimmed = raw.trim().toUpperCase().replace(/\s+/g, '-');
  // Normalize "B 1204" / "b1204" / "B-1204" -> "B-1204"
  return trimmed.replace(/([A-Z])(\d)/, '$1-$2');
}

/**
 * STEP 1: Register a parcel. Prepaid -> registered; COD -> awaiting_approval.
 * Resolves apartment_id from flat_number when possible.
 */
export async function createParcel(input: CreateParcelInput): Promise<Parcel> {
  const flat_number = normalizeFlat(input.flat_number);
  if (!flat_number) throw new Error('flat_required');
  if (!input.courier_name?.trim()) throw new Error('courier_required');
  if (input.payment_type === 'cod') {
    const amt = Number(input.cod_amount);
    if (!Number.isFinite(amt) || amt <= 0) throw new Error('cod_amount_required');
  }

  // Look up apartment (optional — flat may not be pre-registered).
  const { data: apt } = await supabase
    .from('apartments')
    .select('id')
    .eq('flat_number', flat_number)
    .maybeSingle();

  const isCod = input.payment_type === 'cod';
  const tracking_id = genTrackingId();

  const row = {
    tracking_id,
    apartment_id: apt?.id ?? null,
    flat_number,
    courier_name: input.courier_name.trim(),
    payment_type: input.payment_type,
    cod_amount: isCod ? Number(input.cod_amount) : null,
    notes: input.notes?.trim() || null,
    approval_status: (isCod ? 'pending' : 'not_required') as ApprovalStatus,
    parcel_status: (isCod ? 'awaiting_approval' : 'registered') as ParcelStatus,
  };

  const { data, error } = await supabase
    .from('parcels')
    .insert(row)
    .select()
    .single();
  if (error) throw new Error(error.message);
  const parcel = data as Parcel;

  await logEvent(parcel.id, 'registered', 'guard', 'Parcel registered by security guard');
  return parcel;
}

/**
 * STEP 2: Resident approves or rejects a pending COD parcel.
 */
export async function decideCod(
  tracking_id: string,
  approve: boolean
): Promise<Parcel> {
  const { data: parcel, error } = await supabase
    .from('parcels')
    .select()
    .eq('tracking_id', tracking_id.trim().toUpperCase())
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!parcel) throw new Error('not_found');
  const p = parcel as Parcel;

  if (p.payment_type !== 'cod') throw new Error('not_cod');
  if (p.approval_status !== 'pending') throw new Error('already_handled');

  const approval_status: ApprovalStatus = approve ? 'approved' : 'rejected';
  const parcel_status: ParcelStatus = approve ? 'approved' : 'rejected';

  const { data: updated, error: upErr } = await supabase
    .from('parcels')
    .update({
      approval_status,
      parcel_status,
      approved_at: new Date().toISOString(),
    })
    .eq('id', p.id)
    .select()
    .single();
  if (upErr) throw new Error(upErr.message);

  await logEvent(
    p.id,
    approve ? 'approved' : 'rejected',
    'resident',
    approve ? 'COD parcel approved by resident' : 'COD parcel rejected by resident'
  );
  return updated as Parcel;
}

/**
 * STEP 3: Guard confirms physical receipt. Requires prepaid OR approved COD.
 */
export async function confirmReceipt(tracking_id: string): Promise<Parcel> {
  const { data: parcel, error } = await supabase
    .from('parcels')
    .select()
    .eq('tracking_id', tracking_id.trim().toUpperCase())
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!parcel) throw new Error('not_found');
  const p = parcel as Parcel;

  if (p.parcel_status === 'received') throw new Error('already_received');
  if (p.parcel_status === 'collected') throw new Error('already_received');
  if (p.parcel_status === 'rejected') throw new Error('rejected_cannot_receive');

  // Prepaid: must be 'registered'. COD: must be 'approved'.
  if (p.payment_type === 'cod' && p.approval_status !== 'approved') {
    throw new Error('not_approved');
  }
  if (p.payment_type === 'prepaid' && p.parcel_status !== 'registered') {
    throw new Error('invalid_state');
  }

  const { data: updated, error: upErr } = await supabase
    .from('parcels')
    .update({
      parcel_status: 'received',
      received_at: new Date().toISOString(),
    })
    .eq('id', p.id)
    .select()
    .single();
  if (upErr) throw new Error(upErr.message);

  await logEvent(p.id, 'received', 'guard', 'Physical parcel receipt confirmed by guard');
  return updated as Parcel;
}

/**
 * STEP 5: Resident confirms collection. Prevents duplicates.
 */
export async function collectParcel(tracking_id: string): Promise<Parcel> {
  const { data: parcel, error } = await supabase
    .from('parcels')
    .select()
    .eq('tracking_id', tracking_id.trim().toUpperCase())
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!parcel) throw new Error('not_found');
  const p = parcel as Parcel;

  if (p.parcel_status === 'collected') throw new Error('duplicate_collection');
  if (p.parcel_status !== 'received') throw new Error('not_received');

  const { data: updated, error: upErr } = await supabase
    .from('parcels')
    .update({
      parcel_status: 'collected',
      collected_at: new Date().toISOString(),
    })
    .eq('id', p.id)
    .select()
    .single();
  if (upErr) throw new Error(upErr.message);

  await logEvent(p.id, 'collected', 'resident', 'Parcel collected by resident');
  return updated as Parcel;
}

export async function getParcelByTracking(tracking_id: string): Promise<Parcel | null> {
  const { data, error } = await supabase
    .from('parcels')
    .select()
    .eq('tracking_id', tracking_id.trim().toUpperCase())
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Parcel) ?? null;
}

export async function getParcelsByFlat(flat_number: string): Promise<Parcel[]> {
  const { data, error } = await supabase
    .from('parcels')
    .select()
    .eq('flat_number', normalizeFlat(flat_number))
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data as Parcel[]) ?? [];
}

export async function listParcelsByStatus(status: ParcelStatus): Promise<Parcel[]> {
  const { data, error } = await supabase
    .from('parcels')
    .select()
    .eq('parcel_status', status)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data as Parcel[]) ?? [];
}

export async function listPendingCod(): Promise<Parcel[]> {
  const { data, error } = await supabase
    .from('parcels')
    .select()
    .eq('payment_type', 'cod')
    .eq('approval_status', 'pending')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data as Parcel[]) ?? [];
}

export async function listAwaitingReceipt(): Promise<Parcel[]> {
  // Prepaid 'registered' OR COD 'approved'
  const [prepaid, cod] = await Promise.all([
    supabase
      .from('parcels')
      .select()
      .eq('payment_type', 'prepaid')
      .eq('parcel_status', 'registered')
      .order('created_at', { ascending: false }),
    supabase
      .from('parcels')
      .select()
      .eq('payment_type', 'cod')
      .eq('parcel_status', 'approved')
      .order('created_at', { ascending: false }),
  ]);
  if (prepaid.error) throw new Error(prepaid.error.message);
  if (cod.error) throw new Error(cod.error.message);
  return [...((prepaid.data as Parcel[]) ?? []), ...((cod.data as Parcel[]) ?? [])];
}

export async function listAwaitingCollection(): Promise<Parcel[]> {
  const { data, error } = await supabase
    .from('parcels')
    .select()
    .eq('parcel_status', 'received')
    .order('received_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data as Parcel[]) ?? [];
}

export async function listAllParcels(): Promise<Parcel[]> {
  const { data, error } = await supabase
    .from('parcels')
    .select()
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data as Parcel[]) ?? [];
}

export async function listApartments(): Promise<Apartment[]> {
  const { data, error } = await supabase
    .from('apartments')
    .select()
    .order('flat_number', { ascending: true });
  if (error) throw new Error(error.message);
  return (data as Apartment[]) ?? [];
}

export async function getParcelEvents(parcel_id: string): Promise<ParcelEvent[]> {
  const { data, error } = await supabase
    .from('parcel_events')
    .select()
    .eq('parcel_id', parcel_id)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return (data as ParcelEvent[]) ?? [];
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
  if (error) {
    // Event logging is best-effort; surface to console but don't break the flow.
    console.error('Failed to log parcel event:', error.message);
  }
}

/**
 * Re-seed demo data on demand from the UI. Idempotent: uses ON CONFLICT.
 */
export async function reseedDemoData(): Promise<void> {
  // Ensure apartments exist.
  await supabase.from('apartments').upsert(
    [
      { block: 'B', flat_number: 'B-1204', resident_name: 'Rajesh Kumar', phone: '9876543210' },
      { block: 'A', flat_number: 'A-203', resident_name: 'Priya Sharma', phone: '9123456780' },
    ],
    { onConflict: 'flat_number' }
  );

  const { data: aptB } = await supabase
    .from('apartments')
    .select('id')
    .eq('flat_number', 'B-1204')
    .maybeSingle();
  const { data: aptA } = await supabase
    .from('apartments')
    .select('id')
    .eq('flat_number', 'A-203')
    .maybeSingle();

  if (aptB) {
    await supabase.from('parcels').upsert(
      {
        tracking_id: 'DR-DEMO1',
        apartment_id: aptB.id,
        flat_number: 'B-1204',
        courier_name: 'Flipkart',
        payment_type: 'prepaid',
        cod_amount: null,
        notes: 'Wireless earbuds',
        approval_status: 'not_required',
        parcel_status: 'registered',
        approved_at: null,
        received_at: null,
        collected_at: null,
      },
      { onConflict: 'tracking_id' }
    );
  }
  if (aptA) {
    await supabase.from('parcels').upsert(
      {
        tracking_id: 'DR-DEMO2',
        apartment_id: aptA.id,
        flat_number: 'A-203',
        courier_name: 'Amazon',
        payment_type: 'cod',
        cod_amount: 899,
        notes: 'Coffee maker',
        approval_status: 'pending',
        parcel_status: 'awaiting_approval',
        approved_at: null,
        received_at: null,
        collected_at: null,
      },
      { onConflict: 'tracking_id' }
    );
  }
}
