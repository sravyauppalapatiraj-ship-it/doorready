import { useEffect, useState, useCallback } from 'react';
import { useApp } from '@/lib/app-context';
import { t } from '@/lib/i18n';
import { listAllParcels, getParcelEvents } from '@/lib/api';
import { ParcelCard, EventLog } from '@/components/ParcelCard';
import { EmptyState } from './GuardViews';
import { Loader2, History, X } from 'lucide-react';
import type { Parcel, ParcelEvent } from '@/lib/types';
import type { ToastKind } from '@/components/Toast';

export function ParcelHistory({ notify }: { notify: (kind: ToastKind, msg: string) => void }) {
  const { lang } = useApp();
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Parcel | null>(null);
  const [events, setEvents] = useState<ParcelEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setParcels(await listAllParcels());
    } catch {
      notify('error', t(lang, 'error'));
    } finally {
      setLoading(false);
    }
  }, [lang, notify]);

  useEffect(() => {
    load();
  }, [load]);

  async function openHistory(p: Parcel) {
    setSelected(p);
    setLoadingEvents(true);
    try {
      setEvents(await getParcelEvents(p.id));
    } catch {
      notify('error', t(lang, 'error'));
    } finally {
      setLoadingEvents(false);
    }
  }

  if (selected) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            {t(lang, 'history_for')}{' '}
            <span className="font-mono">{selected.tracking_id}</span>
          </h2>
          <button className="btn-ghost" onClick={() => setSelected(null)}>
            <X className="h-4 w-4" /> {t(lang, 'close')}
          </button>
        </div>
        <ParcelCard parcel={selected} />
        <div className="card p-5">
          <h3 className="mb-3 text-base font-bold text-slate-900">{t(lang, 'events')}</h3>
          {loadingEvents ? (
            <div className="flex justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
            </div>
          ) : (
            <EventLog events={events} />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <History className="h-5 w-5 text-slate-600" />
        <h2 className="text-lg font-bold text-slate-900">{t(lang, 'parcel_history')}</h2>
      </div>
      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      ) : parcels.length === 0 ? (
        <EmptyState message={t(lang, 'no_parcels')} />
      ) : (
        <div className="space-y-3">
          {parcels.map((p) => (
            <ParcelCard key={p.id} parcel={p} onClick={() => openHistory(p)} />
          ))}
        </div>
      )}
    </div>
  );
}
