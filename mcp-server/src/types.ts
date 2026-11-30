/**
 * Shared types and valid state-transition rules for DoorReady parcels.
 *
 * Lifecycle:
 *   prepaid: registered -> received -> collected
 *   cod:     registered -> awaiting_approval -> approved -> received -> collected
 *                                             \-> rejected (terminal)
 *
 * The DB CHECK constraints enforce the *values*; these helpers enforce the
 * *transitions* so the MCP tools (and the frontend) share one source of truth.
 */

export type PaymentType = 'prepaid' | 'cod';
export type ApprovalStatus = 'not_required' | 'pending' | 'approved' | 'rejected';
export type ParcelStatus =
  | 'registered'
  | 'awaiting_approval'
  | 'approved'
  | 'received'
  | 'rejected'
  | 'collected';

export interface ParcelRow {
  id: string;
  tracking_id: string;
  apartment_id: string | null;
  flat_number: string;
  courier_name: string;
  payment_type: PaymentType;
  cod_amount: number | null;
  notes: string | null;
  approval_status: ApprovalStatus;
  parcel_status: ParcelStatus;
  created_at: string;
  approved_at: string | null;
  received_at: string | null;
  collected_at: string | null;
}

export interface ParcelEventRow {
  id: string;
  parcel_id: string;
  event_type: string;
  actor: 'guard' | 'resident' | 'system';
  detail: string | null;
  created_at: string;
}

/**
 * Can the guard confirm physical receipt for this parcel right now?
 * Prepaid: must be 'registered'. COD: must be 'approved'.
 */
export function canReceive(p: Pick<ParcelRow, 'payment_type' | 'parcel_status' | 'approval_status'>): boolean {
  if (p.parcel_status === 'received' || p.parcel_status === 'collected') return false;
  if (p.parcel_status === 'rejected') return false;
  if (p.payment_type === 'prepaid') return p.parcel_status === 'registered';
  return p.payment_type === 'cod' && p.approval_status === 'approved' && p.parcel_status === 'approved';
}

/**
 * Can a resident collect this parcel right now? Only when physically received
 * by the guard and not already collected.
 */
export function canCollect(p: Pick<ParcelRow, 'parcel_status'>): boolean {
  return p.parcel_status === 'received';
}

/**
 * Can a resident still approve/reject this COD parcel?
 */
export function canDecideCod(p: Pick<ParcelRow, 'payment_type' | 'approval_status'>): boolean {
  return p.payment_type === 'cod' && p.approval_status === 'pending';
}

export function normalizeFlat(raw: string): string {
  const trimmed = raw.trim().toUpperCase().replace(/\s+/g, '-');
  return trimmed.replace(/([A-Z])(\d)/, '$1-$2');
}

export function genTrackingId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `DR-${s}`;
}
