import { IndianRupee } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { recordWagePayment, updateWagePayment } from '../../db/labourRepository';
import { formatINR, todayISO } from '../../domain/formatters';
import type { PaymentMethod, WagePayment, WagePaymentKind } from '../../domain/types';
import { wagePaymentInputSchema } from '../../domain/validation';
import { ModalShell } from '../../shared/ModalShell';

export interface WagePaymentTarget {
  label: string;
  workerId?: string;
  attendanceEntryId?: string;
  batchGroupId?: string;
  suggestedAmount: number;
  defaultKind: WagePaymentKind;
  editingPayment?: WagePayment;
}

interface WagePaymentModalProps {
  open: boolean;
  onClose: () => void;
  target: WagePaymentTarget | null;
}

const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'upi', 'bank_transfer', 'other'];

export function WagePaymentModal({ open, onClose, target }: WagePaymentModalProps) {
  const { t } = useTranslation();

  const [paymentDate, setPaymentDate] = useState(todayISO());
  const [paymentKind, setPaymentKind] = useState<WagePaymentKind>('wage_payment');
  const [amountPaid, setAmountPaid] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !target) return;
    setErrors({});
    if (target.editingPayment) {
      setPaymentDate(target.editingPayment.paymentDate);
      setPaymentKind(target.editingPayment.paymentKind);
      setAmountPaid(String(target.editingPayment.amountPaid));
      setPaymentMethod(target.editingPayment.paymentMethod);
      setNotes(target.editingPayment.notes ?? '');
    } else {
      setPaymentDate(todayISO());
      setPaymentKind(target.defaultKind);
      setAmountPaid(target.suggestedAmount > 0 ? String(target.suggestedAmount) : '');
      setPaymentMethod('cash');
      setNotes('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    target?.workerId,
    target?.batchGroupId,
    target?.attendanceEntryId,
    target?.editingPayment?.id,
  ]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!target) return;
    setErrors({});

    const parsed = wagePaymentInputSchema.safeParse({
      paymentDate,
      paymentKind,
      workerId: target.workerId,
      attendanceEntryId: target.attendanceEntryId,
      batchGroupId: target.batchGroupId,
      amountPaid,
      paymentMethod,
      notes,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        next[String(issue.path[0] ?? 'form')] = t(issue.message);
      }
      setErrors(next);
      return;
    }

    try {
      setSaving(true);
      if (target.editingPayment) {
        await updateWagePayment(target.editingPayment.id, parsed.data);
      } else {
        await recordWagePayment(parsed.data);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell open={open} onClose={onClose} title={t('labour.recordPayment')}>
      {target && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
            <div className="text-sm font-bold text-emerald-900 dark:text-emerald-100">
              {target.label}
            </div>
            {target.suggestedAmount > 0 && (
              <div className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5">
                {t('labour.outstanding')}: <strong>{formatINR(target.suggestedAmount)}</strong>
              </div>
            )}
          </div>

          {target.workerId && (
            <div>
              <label className="block text-sm font-semibold mb-1.5">Type</label>
              <div className="grid grid-cols-2 gap-2">
                {(['wage_payment', 'advance'] as WagePaymentKind[]).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setPaymentKind(kind)}
                    className={`min-h-[44px] rounded-xl border text-sm font-bold ${
                      paymentKind === kind
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200'
                        : 'border-stone-200 dark:border-stone-700'
                    }`}
                  >
                    {t(`labour.paymentKind.${kind}`)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-sm font-semibold">{t('expenses.amount')} *</label>
              {target.suggestedAmount > 0 && (
                <button
                  type="button"
                  onClick={() => setAmountPaid(String(target.suggestedAmount))}
                  className="text-xs font-bold text-emerald-700 dark:text-emerald-400"
                >
                  Full: {formatINR(target.suggestedAmount)}
                </button>
              )}
            </div>
            <div className="relative">
              <IndianRupee className="w-5 h-5 text-emerald-700 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                className="w-full min-h-[52px] pl-10 pr-4 rounded-xl border-2 border-emerald-600/50 bg-emerald-50/20 dark:bg-stone-800 text-2xl font-bold"
              />
            </div>
            {errors.amountPaid && <p className="text-xs text-red-600 mt-1">{errors.amountPaid}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold mb-1">{t('expenses.date')}</label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">
                {t('expenses.paymentMethod')}
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t(`paymentMethods.${m}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold mb-1">{t('expenses.notes')}</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('common.optional')}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[48px] rounded-xl border border-stone-300 dark:border-stone-700 font-semibold"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-[2] min-h-[48px] rounded-xl bg-emerald-700 text-white font-bold"
            >
              {t('common.save')}
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  );
}
