import { useEffect, useState } from 'react';
import { useApp } from '@/lib/app-context';
import { t } from '@/lib/i18n';
import { speak } from '@/lib/voice';
import {
  listAllParcels,
  listPendingCod,
  listAwaitingReceipt,
  listAwaitingCollection,
  reseedDemoData,
} from '@/lib/api';
import type { Parcel } from '@/lib/types';
import {
  Package,
  Clock,
  PackageCheck,
  HandCoins,
  RefreshCw,
  ShieldCheck,
  UserRound,
  ArrowRight,
} from 'lucide-react';
import type { ToastKind } from '@/components/Toast';

interface Props {
  onNavigate: (view: string) => void;
  notify: (kind: ToastKind, msg: string) => void;
}

export function Dashboard({ onNavigate, notify }: Props) {
  const { lang, role } = useApp();
  const [total, setTotal] = useState(0);
  const [pending, setPending] = useState(0);
  const [receipt, setReceipt] = useState(0);
  const [collection, setCollection] = useState(0);
  const [loading, setLoading] = useState(true);
  const [reseeding, setReseeding] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [all, p, r, c] = await Promise.all([
        listAllParcels(),
        listPendingCod(),
        listAwaitingReceipt(),
        listAwaitingCollection(),
      ]);
      setTotal(all.length);
      setPending(p.length);
      setReceipt(r.length);
      setCollection(c.length);
    } catch {
      notify('error', t(lang, 'error'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stats = [
    { key: 'total_parcels', value: total, Icon: Package, color: 'text-slate-700 bg-slate-100', view: 'history' },
    {
      key: 'pending_cod',
      value: pending,
      Icon: Clock,
      color: 'text-amber-700 bg-amber-100',
      view: role === 'resident' ? 'my-parcels' : 'pending',
    },
    {
      key: 'awaiting_guard',
      value: receipt,
      Icon: PackageCheck,
      color: 'text-indigo-700 bg-indigo-100',
      view: 'receipt',
    },
    {
      key: 'awaiting_collection',
      value: collection,
      Icon: HandCoins,
      color: 'text-emerald-700 bg-emerald-100',
      view: role === 'resident' ? 'my-parcels' : 'history',
    },
  ];

  async function handleReseed() {
    setReseeding(true);
    try {
      await reseedDemoData();
      await load();
      notify('success', 'Demo data reset.');
    } catch {
      notify('error', t(lang, 'error'));
    } finally {
      setReseeding(false);
    }
  }

  const roleLabel = role === 'guard' ? t(lang, 'guard_mode') : t(lang, 'resident_mode');
  const RoleIcon = role === 'guard' ? ShieldCheck : UserRound;

  return (
    <div className="space-y-5">
      <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <RoleIcon className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">{roleLabel}</h2>
            <p className="text-xs font-medium text-amber-700">
              {t(lang, 'demo_mode')} — {role === 'guard' ? t(lang, 'guard_mode') : t(lang, 'resident_mode')}
            </p>
          </div>
        </div>
        <button
          onClick={handleReseed}
          disabled={reseeding}
          className="btn-secondary"
          title="Reset demo parcels to their initial state"
        >
          <RefreshCw className={`h-4 w-4 ${reseeding ? 'animate-spin' : ''}`} />
          Reset demo data
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <button
            key={s.key}
            onClick={() => onNavigate(s.view)}
            className="card group flex flex-col gap-2 p-4 text-left transition hover:border-slate-300 hover:shadow-md"
          >
            <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${s.color}`}>
              <s.Icon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900">
                {loading ? '—' : s.value}
              </p>
              <p className="text-xs font-medium text-slate-500">{t(lang, s.key)}</p>
            </div>
            <ArrowRight className="ml-auto h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500" />
          </button>
        ))}
      </div>

      <div className="card p-5">
        <h3 className="mb-3 text-base font-bold text-slate-900">Quick actions</h3>
        <div className="flex flex-wrap gap-2">
          {role === 'guard' ? (
            <>
              <button className="btn-primary" onClick={() => onNavigate('register')}>
                {t(lang, 'register_parcel')}
              </button>
              <button className="btn-secondary" onClick={() => onNavigate('pending')}>
                {t(lang, 'pending_approvals')}
              </button>
              <button className="btn-secondary" onClick={() => onNavigate('receipt')}>
                {t(lang, 'guard_receipt')}
              </button>
            </>
          ) : (
            <>
              <button className="btn-primary" onClick={() => onNavigate('my-parcels')}>
                {t(lang, 'my_parcels')}
              </button>
              <button className="btn-secondary" onClick={() => onNavigate('track')}>
                {t(lang, 'track_parcel')}
              </button>
              <button className="btn-secondary" onClick={() => onNavigate('collection')}>
                {t(lang, 'collection')}
              </button>
            </>
          )}
          <button className="btn-ghost" onClick={() => onNavigate('history')}>
            {t(lang, 'parcel_history')}
          </button>
        </div>
      </div>

      <div className="card p-5">
        <h3 className="mb-2 text-base font-bold text-slate-900">Demo parcels</h3>
        <ul className="space-y-2 text-sm text-slate-600">
          <li>
            <span className="font-mono font-semibold text-slate-900">DR-DEMO1</span> — Flat
            B-1204, Flipkart, Prepaid (ready to be received then collected).
          </li>
          <li>
            <span className="font-mono font-semibold text-slate-900">DR-DEMO2</span> — Flat
            A-203, Amazon, COD ₹899 (awaiting resident approval).
          </li>
        </ul>
        <p className="mt-3 text-xs text-slate-400">
          Voice replies use your browser's speech synthesis. Tap any mic button to speak.
        </p>
        <button
          className="btn-ghost mt-2"
          onClick={() => speak(role === 'guard' ? 'DoorReady guard mode is ready.' : 'DoorReady resident mode is ready.', lang)}
        >
          Test voice output
        </button>
      </div>
    </div>
  );
}
