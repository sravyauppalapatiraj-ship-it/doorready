import type { ParcelStatus, PaymentType, ApprovalStatus } from '@/lib/types';
import {
  Clock,
  CheckCircle2,
  XCircle,
  PackageCheck,
  Package,
  HandCoins,
  Inbox,
} from 'lucide-react';

export function StatusBadge({ status }: { status: ParcelStatus }) {
  const map: Record<ParcelStatus, { cls: string; label: string; Icon: typeof Clock }> = {
    registered: { cls: 'bg-sky-100 text-sky-800', label: 'Registered', Icon: Package },
    awaiting_approval: {
      cls: 'bg-amber-100 text-amber-800',
      label: 'Awaiting approval',
      Icon: Clock,
    },
    approved: { cls: 'bg-brand-100 text-brand-800', label: 'Approved', Icon: CheckCircle2 },
    received: {
      cls: 'bg-indigo-100 text-indigo-800',
      label: 'Received by guard',
      Icon: PackageCheck,
    },
    rejected: { cls: 'bg-rose-100 text-rose-800', label: 'Rejected', Icon: XCircle },
    collected: {
      cls: 'bg-emerald-100 text-emerald-800',
      label: 'Collected',
      Icon: HandCoins,
    },
  };
  const { cls, label, Icon } = map[status];
  return (
    <span className={`badge ${cls}`}>
      <Icon className="h-3.5 w-3.5" />
      {label}
    </span>
  );
}

export function PaymentBadge({
  type,
  amount,
}: {
  type: PaymentType;
  amount?: number | null;
}) {
  if (type === 'prepaid') {
    return (
      <span className="badge bg-emerald-50 text-emerald-700 border border-emerald-200">
        <Inbox className="h-3.5 w-3.5" />
        Prepaid
      </span>
    );
  }
  return (
    <span className="badge bg-amber-50 text-amber-700 border border-amber-200">
      <HandCoins className="h-3.5 w-3.5" />
      COD {amount ? `₹${Number(amount).toLocaleString('en-IN')}` : ''}
    </span>
  );
}

export function ApprovalBadge({ status }: { status: ApprovalStatus }) {
  const map: Record<ApprovalStatus, { cls: string; label: string }> = {
    not_required: { cls: 'bg-slate-100 text-slate-600', label: 'Approval not required' },
    pending: { cls: 'bg-amber-100 text-amber-800', label: 'Pending resident approval' },
    approved: { cls: 'bg-emerald-100 text-emerald-800', label: 'Approved by resident' },
    rejected: { cls: 'bg-rose-100 text-rose-800', label: 'Rejected by resident' },
  };
  const { cls, label } = map[status];
  return <span className={`badge ${cls}`}>{label}</span>;
}
