import { useState } from 'react';
import { useApp } from '@/lib/app-context';
import { t } from '@/lib/i18n';
import { speak } from '@/lib/voice';
import { createParcel } from '@/lib/api';
import { VoiceInput } from '@/components/VoiceInput';
import type { PaymentType } from '@/lib/types';
import type { ToastKind } from '@/components/Toast';
import { Loader2, Package, Truck, Building2, HandCoins, Inbox, CheckCircle2 } from 'lucide-react';

interface Props {
  notify: (kind: ToastKind, msg: string) => void;
  onDone: () => void;
}

export function RegisterParcel({ notify, onDone }: Props) {
  const { lang } = useApp();
  const [flat, setFlat] = useState('');
  const [courier, setCourier] = useState('');
  const [paymentType, setPaymentType] = useState<PaymentType>('prepaid');
  const [codAmount, setCodAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const isCod = paymentType === 'cod';

  async function submit() {
    if (!flat.trim()) {
      notify('error', t(lang, 'flat_missing'));
      return;
    }
    if (!courier.trim()) {
      notify('error', t(lang, 'courier_missing'));
      return;
    }
    if (isCod) {
      const amt = Number(codAmount);
      if (!Number.isFinite(amt) || amt <= 0) {
        notify('error', t(lang, 'amount_missing'));
        return;
      }
    }
    setSubmitting(true);
    try {
      const parcel = await createParcel({
        flat_number: flat,
        courier_name: courier,
        payment_type: paymentType,
        cod_amount: isCod ? Number(codAmount) : null,
        notes: notes || null,
      });
      setResult(parcel.tracking_id);
      notify('success', `${t(lang, 'registered_ok')} ${parcel.tracking_id}`);
      speak(
        t(lang, 'spoken_reply_registered', { flat: parcel.flat_number, tracking: parcel.tracking_id }),
        lang
      );
      setFlat('');
      setCourier('');
      setCodAmount('');
      setNotes('');
    } catch (e) {
      notify('error', t(lang, 'error'));
      console.error(e);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="card p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <Package className="h-5 w-5 text-brand-600" />
          {t(lang, 'register_parcel')}
        </h2>

        {result && (
          <div className="fade-in mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="flex items-center gap-2 text-emerald-800">
              <CheckCircle2 className="h-5 w-5" />
              <span className="font-semibold">{t(lang, 'registered_ok')}</span>
            </div>
            <p className="mt-1 font-mono text-xl font-bold text-emerald-900">{result}</p>
          </div>
        )}

        <div className="mt-4 space-y-4">
          <div>
            <label className="label" htmlFor="flat">
              <Building2 className="mr-1 inline h-4 w-4 text-slate-400" />
              {t(lang, 'flat_number')}
            </label>
            <VoiceInput
              id="flat"
              value={flat}
              onChange={setFlat}
              placeholder="e.g. B-1204"
              promptKey="say_flat"
            />
          </div>

          <div>
            <label className="label" htmlFor="courier">
              <Truck className="mr-1 inline h-4 w-4 text-slate-400" />
              {t(lang, 'courier_name')}
            </label>
            <VoiceInput
              id="courier"
              value={courier}
              onChange={setCourier}
              placeholder="e.g. Delhivery"
              promptKey="say_courier"
            />
          </div>

          <div>
            <span className="label">{t(lang, 'payment_type')}</span>
            <div className="grid grid-cols-2 gap-2">
              <PaymentOption
                active={paymentType === 'prepaid'}
                onClick={() => setPaymentType('prepaid')}
                Icon={Inbox}
                label={t(lang, 'prepaid')}
              />
              <PaymentOption
                active={paymentType === 'cod'}
                onClick={() => setPaymentType('cod')}
                Icon={HandCoins}
                label={t(lang, 'cod')}
              />
            </div>
          </div>

          {isCod && (
            <div className="fade-in">
              <label className="label" htmlFor="amount">
                {t(lang, 'cod_amount')} ({t(lang, 'rupee')})
              </label>
              <VoiceInput
                id="amount"
                type="number"
                value={codAmount}
                onChange={setCodAmount}
                placeholder="e.g. 899"
                promptKey="say_amount"
              />
            </div>
          )}

          <div>
            <label className="label" htmlFor="notes">
              {t(lang, 'notes')}
            </label>
            <input
              id="notes"
              className="input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional description"
            />
          </div>

          <div className="flex gap-2 pt-2">
            <button className="btn-primary flex-1" onClick={submit} disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Package className="h-4 w-4" />}
              {t(lang, 'register')}
            </button>
            <button className="btn-secondary" onClick={onDone}>
              {t(lang, 'back')}
            </button>
          </div>
        </div>
      </div>

      <p className="text-center text-xs text-slate-400">
        {isCod ? t(lang, 'cod_hint') : t(lang, 'prepaid_hint')}
      </p>
    </div>
  );
}

function PaymentOption({
  active,
  onClick,
  Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  Icon: typeof Inbox;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
        active
          ? 'border-brand-600 bg-brand-50 text-brand-700 ring-1 ring-brand-600'
          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
      }`}
      aria-pressed={active}
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
}
