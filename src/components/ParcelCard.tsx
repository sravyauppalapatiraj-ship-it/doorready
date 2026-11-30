import type { Parcel, ParcelEvent } from '@/lib/types';
import { StatusBadge, PaymentBadge, ApprovalBadge } from './StatusBadge';
import { Building2, Truck, Clock, CheckCircle2, PackageCheck, HandCoins, XCircle } from 'lucide-react';

function fmtDate(s: string | null): string {
  if (!s) return '—';
  const d = new Date(s);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ParcelCard({
  parcel,
  children,
  onClick,
}: {
  parcel: Parcel;
  children?: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <div
      className={`card p-4 ${onClick ? 'cursor-pointer hover:border-slate-300 hover:shadow-md transition' : ''}`}
      onClick={onClick}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold text-slate-900">
              {parcel.tracking_id}
            </span>
            <PaymentBadge type={parcel.payment_type} amount={parcel.cod_amount} />
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-sm text-slate-600">
            <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="font-medium text-slate-700">{parcel.flat_number}</span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
            <Truck className="h-4 w-4 shrink-0 text-slate-400" />
            <span>{parcel.courier_name}</span>
          </div>
          {parcel.notes && (
            <p className="mt-1.5 text-xs text-slate-500">{parcel.notes}</p>
          )}
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <StatusBadge status={parcel.parcel_status} />
          {parcel.payment_type === 'cod' && <ApprovalBadge status={parcel.approval_status} />}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-slate-500 sm:grid-cols-4">
        <div className="flex items-center gap-1">
          <Clock className="h-3.5 w-3.5" /> {fmtDate(parcel.created_at)}
        </div>
        <div className="flex items-center gap-1">
          <CheckCircle2 className="h-3.5 w-3.5" /> {fmtDate(parcel.approved_at)}
        </div>
        <div className="flex items-center gap-1">
          <PackageCheck className="h-3.5 w-3.5" /> {fmtDate(parcel.received_at)}
        </div>
        <div className="flex items-center gap-1">
          <HandCoins className="h-3.5 w-3.5" /> {fmtDate(parcel.collected_at)}
        </div>
      </div>

      {children && <div className="mt-3 border-t border-slate-100 pt-3">{children}</div>}
    </div>
  );
}

export function EventLog({ events }: { events: ParcelEvent[] }) {
  const iconFor = (t: string) => {
    switch (t) {
      case 'registered':
        return <Clock className="h-4 w-4 text-sky-600" />;
      case 'approved':
        return <CheckCircle2 className="h-4 w-4 text-brand-600" />;
      case 'rejected':
        return <XCircle className="h-4 w-4 text-rose-600" />;
      case 'received':
        return <PackageCheck className="h-4 w-4 text-indigo-600" />;
      case 'collected':
        return <HandCoins className="h-4 w-4 text-emerald-600" />;
      default:
        return <Clock className="h-4 w-4 text-slate-500" />;
    }
  };
  if (events.length === 0) {
    return <p className="py-4 text-center text-sm text-slate-400">No events recorded.</p>;
  }
  return (
    <ol className="space-y-3">
      {events.map((e) => (
        <li key={e.id} className="flex gap-3">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100">
            {iconFor(e.event_type)}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold capitalize text-slate-800">{e.event_type}</p>
            {e.detail && <p className="text-xs text-slate-500">{e.detail}</p>}
            <p className="text-[11px] text-slate-400">
              {fmtDate(e.created_at)} · {e.actor}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
