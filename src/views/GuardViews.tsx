import { useEffect, useState, useCallback } from 'react';
import { useApp } from '@/lib/app-context';
import { t } from '@/lib/i18n';
import { listPendingCod, listAwaitingReceipt, confirmReceipt } from '@/lib/api';
import { ParcelCard } from '@/components/ParcelCard';
import { Loader2, ShieldCheck, PackageCheck, Inbox } from 'lucide-react';
import type { Parcel } from '@/lib/types';
import type { ToastKind } from '@/components/Toast';

interface Props {
  notify: (kind: ToastKind, msg: string) => void;
}

export function PendingApprovals({ notify }: Props) {
  const { lang } = useApp();
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setParcels(await listPendingCod());
    } catch {
      notify('error', t(lang, 'error'));
    } finally {
      setLoading(false);
    }
  }, [lang, notify]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-amber-600" />
        <h2 className="text-lg font-bold text-slate-900">{t(lang, 'pending_approvals')}</h2>
      </div>
      <p className="text-sm text-slate-500">
        COD parcels awaiting resident approval. Residents approve or reject them from Resident
        mode.
      </p>
      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      ) : parcels.length === 0 ? (
        <EmptyState message={t(lang, 'no_pending')} />
      ) : (
        <div className="space-y-3">
          {parcels.map((p) => (
            <ParcelCard key={p.id} parcel={p} />
          ))}
        </div>
      )}
    </div>
  );
}

export function GuardReceipt({ notify }: Props) {
  const { lang } = useApp();
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setParcels(await listAwaitingReceipt());
    } catch {
      notify('error', t(lang, 'error'));
    } finally {
      setLoading(false);
    }
  }, [lang, notify]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleConfirm(p: Parcel) {
    setBusyId(p.id);
    try {
      await confirmReceipt(p.tracking_id);
      notify('success', t(lang, 'received_ok'));
      await load();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'error';
      const mapped =
        msg === 'not_approved'
          ? t(lang, 'not_approved')
          : msg === 'already_received'
            ? t(lang, 'already_received')
            : t(lang, 'error');
      notify('error', mapped);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <PackageCheck className="h-5 w-5 text-indigo-600" />
        <h2 className="text-lg font-bold text-slate-900">{t(lang, 'guard_receipt')}</h2>
      </div>
      <p className="text-sm text-slate-500">
        Confirm physical handover of parcels. Prepaid parcels can be received directly; COD
        parcels require resident approval first.
      </p>
      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      ) : parcels.length === 0 ? (
        <EmptyState message={t(lang, 'no_receipt')} />
      ) : (
        <div className="space-y-3">
          {parcels.map((p) => (
            <ParcelCard key={p.id} parcel={p}>
              <button
                className="btn-primary w-full"
                onClick={() => handleConfirm(p)}
                disabled={busyId === p.id}
              >
                {busyId === p.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <PackageCheck className="h-4 w-4" />
                )}
                {t(lang, 'confirm_receipt')}
              </button>
            </ParcelCard>
          ))}
        </div>
      )}
    </div>
  );
}

export function EmptyState({ message, icon: Icon = Inbox }: { message: string; icon?: typeof Inbox }) {
  return (
    <div className="card flex flex-col items-center gap-2 py-12 text-center">
      <Icon className="h-8 w-8 text-slate-300" />
      <p className="text-sm font-medium text-slate-400">{message}</p>
    </div>
  );
}
