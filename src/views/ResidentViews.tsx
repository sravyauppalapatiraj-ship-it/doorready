import { useState } from 'react';
import { useApp } from '@/lib/app-context';
import { t } from '@/lib/i18n';
import { speak } from '@/lib/voice';
import {
  getParcelByTracking,
  getParcelEvents,
  getParcelsByFlat,
  decideCod,
  collectParcel,
} from '@/lib/api';
import { VoiceInput } from '@/components/VoiceInput';
import { ParcelCard, EventLog } from '@/components/ParcelCard';
import { Loader2, Search, Package, X } from 'lucide-react';
import type { Parcel, ParcelEvent } from '@/lib/types';
import type { ToastKind } from '@/components/Toast';

const STATUS_KEYS: Record<string, string> = {
  registered: 'registered',
  awaiting_approval: 'awaiting_approval',
  approved: 'approved',
  received: 'received',
  rejected: 'rejected',
  collected: 'collected',
};

export function TrackParcel({ notify }: { notify: (kind: ToastKind, msg: string) => void }) {
  const { lang } = useApp();
  const [query, setQuery] = useState('');
  const [parcel, setParcel] = useState<Parcel | null>(null);
  const [events, setEvents] = useState<ParcelEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  async function doTrack(id?: string) {
    const q = (id ?? query).trim();
    if (!q) {
      notify('error', t(lang, 'tracking_missing'));
      return;
    }
    setLoading(true);
    setSearched(true);
    try {
      const p = await getParcelByTracking(q);
      if (!p) {
        setParcel(null);
        setEvents([]);
        notify('error', t(lang, 'not_found'));
        speak(t(lang, 'spoken_reply_not_found', { tracking: q }), lang);
        return;
      }
      setParcel(p);
      setEvents(await getParcelEvents(p.id));
      const statusLabel = t(lang, STATUS_KEYS[p.parcel_status] ?? 'status');
      speak(t(lang, 'spoken_reply_status', { tracking: p.tracking_id, status: statusLabel }), lang);
    } catch {
      notify('error', t(lang, 'error'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-center gap-2">
        <Search className="h-5 w-5 text-brand-600" />
        <h2 className="text-lg font-bold text-slate-900">{t(lang, 'track_parcel')}</h2>
      </div>

      <div className="card p-5">
        <label className="label" htmlFor="track">
          {t(lang, 'tracking_id')}
        </label>
        <VoiceInput
          id="track"
          value={query}
          onChange={setQuery}
          placeholder="e.g. DR-DEMO1"
          promptKey="say_tracking"
        />
        <button
          className="btn-primary mt-3 w-full"
          onClick={() => doTrack()}
          disabled={loading}
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          {t(lang, 'track')}
        </button>
      </div>

      {searched && parcel && (
        <div className="space-y-3 fade-in">
          <ParcelCard parcel={parcel} />
          <div className="card p-5">
            <h3 className="mb-3 text-base font-bold text-slate-900">{t(lang, 'events')}</h3>
            <EventLog events={events} />
          </div>
        </div>
      )}
      {searched && !parcel && !loading && (
        <div className="card flex items-center gap-3 p-4 text-slate-500">
          <Package className="h-5 w-5 text-slate-300" />
          <span>{t(lang, 'not_found')}</span>
        </div>
      )}
    </div>
  );
}

export function MyParcels({ notify }: { notify: (kind: ToastKind, msg: string) => void }) {
  const { lang } = useApp();
  const [flat, setFlat] = useState('');
  const [parcels, setParcels] = useState<Parcel[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function search() {
    if (!flat.trim()) {
      notify('error', t(lang, 'flat_missing'));
      return;
    }
    setLoading(true);
    try {
      setParcels(await getParcelsByFlat(flat));
    } catch {
      notify('error', t(lang, 'error'));
    } finally {
      setLoading(false);
    }
  }

  async function decide(p: Parcel, approve: boolean) {
    setBusyId(p.id);
    try {
      const updated = await decideCod(p.tracking_id, approve);
      notify('success', approve ? t(lang, 'approved_ok') : t(lang, 'rejected_ok'));
      speak(approve ? t(lang, 'spoken_reply_approved') : t(lang, 'spoken_reply_rejected'), lang);
      setParcels((prev) =>
        prev ? prev.map((x) => (x.id === updated.id ? updated : x)) : prev
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'error';
      notify('error', msg === 'already_handled' ? t(lang, 'already_handled') : t(lang, 'error'));
    } finally {
      setBusyId(null);
    }
  }

  async function collect(p: Parcel) {
    setBusyId(p.id);
    try {
      const updated = await collectParcel(p.tracking_id);
      notify('success', t(lang, 'collected_ok'));
      speak(t(lang, 'spoken_reply_collected'), lang);
      setParcels((prev) =>
        prev ? prev.map((x) => (x.id === updated.id ? updated : x)) : prev
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'error';
      notify(
        'error',
        msg === 'duplicate_collection'
          ? t(lang, 'duplicate_collection')
          : msg === 'not_received'
            ? t(lang, 'not_approved')
            : t(lang, 'error')
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-slate-900">{t(lang, 'my_parcels')}</h2>
      <div className="card p-5">
        <label className="label" htmlFor="myflat">
          {t(lang, 'select_flat')}
        </label>
        <VoiceInput
          id="myflat"
          value={flat}
          onChange={setFlat}
          placeholder="e.g. A-203"
          promptKey="say_flat"
        />
        <button className="btn-primary mt-3 w-full" onClick={search} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          {t(lang, 'track')}
        </button>
        <p className="mt-2 text-xs text-slate-400">Demo flats: B-1204, A-203</p>
      </div>

      {parcels !== null && (
        <div className="space-y-3">
          {parcels.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">{t(lang, 'no_parcels')}</p>
          ) : (
            parcels.map((p) => (
              <ParcelCard key={p.id} parcel={p}>
                <div className="flex flex-wrap gap-2">
                  {p.payment_type === 'cod' && p.approval_status === 'pending' && (
                    <>
                      <button
                        className="btn-success flex-1"
                        onClick={() => decide(p, true)}
                        disabled={busyId === p.id}
                      >
                        {t(lang, 'approve')}
                      </button>
                      <button
                        className="btn-danger flex-1"
                        onClick={() => decide(p, false)}
                        disabled={busyId === p.id}
                      >
                        {t(lang, 'reject')}
                      </button>
                    </>
                  )}
                  {p.parcel_status === 'received' && (
                    <button
                      className="btn-success w-full"
                      onClick={() => collect(p)}
                      disabled={busyId === p.id}
                    >
                      {busyId === p.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Package className="h-4 w-4" />
                      )}
                      {t(lang, 'confirm_collection')}
                    </button>
                  )}
                  {p.parcel_status === 'collected' && (
                    <p className="w-full text-center text-xs font-medium text-emerald-700">
                      {t(lang, 'collected')} ✓
                    </p>
                  )}
                  {p.parcel_status === 'rejected' && (
                    <p className="w-full text-center text-xs font-medium text-rose-600">
                      {t(lang, 'rejected')} — {t(lang, 'not_approved')}
                    </p>
                  )}
                </div>
              </ParcelCard>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function Collection({ notify }: { notify: (kind: ToastKind, msg: string) => void }) {
  const { lang } = useApp();
  const [query, setQuery] = useState('');
  const [parcel, setParcel] = useState<Parcel | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function doTrack() {
    const q = query.trim();
    if (!q) return;
    setLoading(true);
    setParcel(null);
    try {
      const p = await getParcelByTracking(q);
      setParcel(p);
    } catch {
      notify('error', t(lang, 'error'));
    } finally {
      setLoading(false);
    }
  }

  async function collect() {
    if (!parcel) return;
    setSubmitting(true);
    try {
      const updated = await collectParcel(parcel.tracking_id);
      setParcel(updated);
      notify('success', t(lang, 'collected_ok'));
      speak(t(lang, 'spoken_reply_collected'), lang);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'error';
      notify(
        'error',
        msg === 'duplicate_collection'
          ? t(lang, 'duplicate_collection')
          : msg === 'not_received'
            ? t(lang, 'not_approved')
            : t(lang, 'error')
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h2 className="text-lg font-bold text-slate-900">{t(lang, 'collection')}</h2>
      <div className="card p-5">
        <label className="label" htmlFor="coll">
          {t(lang, 'tracking_id')}
        </label>
        <VoiceInput
          id="coll"
          value={query}
          onChange={setQuery}
          placeholder="e.g. DR-DEMO1"
          promptKey="say_tracking"
        />
        <button className="btn-primary mt-3 w-full" onClick={doTrack} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          {t(lang, 'track')}
        </button>
      </div>

      {parcel && (
        <div className="space-y-3 fade-in">
          <ParcelCard parcel={parcel} />
          {parcel.parcel_status === 'collected' ? (
            <div className="card flex items-center gap-2 p-4 text-emerald-700">
              <X className="h-5 w-5" />
              <span className="font-medium">{t(lang, 'duplicate_collection')}</span>
            </div>
          ) : parcel.parcel_status === 'received' ? (
            <button className="btn-success w-full" onClick={collect} disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Package className="h-4 w-4" />}
              {t(lang, 'confirm_collection')}
            </button>
          ) : (
            <p className="text-center text-sm text-slate-500">
              Parcel must be received by the guard before collection.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
