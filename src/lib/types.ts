export type PaymentType = 'prepaid' | 'cod';
export type ApprovalStatus = 'not_required' | 'pending' | 'approved' | 'rejected';
export type ParcelStatus =
  | 'registered'
  | 'awaiting_approval'
  | 'approved'
  | 'received'
  | 'rejected'
  | 'collected';

export interface Apartment {
  id: string;
  block: string;
  flat_number: string;
  resident_name: string;
  phone: string | null;
  created_at: string;
}

export interface Parcel {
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

export interface ParcelEvent {
  id: string;
  parcel_id: string;
  event_type: string;
  actor: 'guard' | 'resident' | 'system';
  detail: string | null;
  created_at: string;
}

export type Language = 'en' | 'hi' | 'te';
export type Role = 'guard' | 'resident';
