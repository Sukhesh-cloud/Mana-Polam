import { ChevronDown, ChevronUp, IndianRupee } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { createExpense, updateExpense } from '../../db/repository';
import { useFarmData } from '../../db/useFarmData';
import { todayISO } from '../../domain/formatters';
import type { Expense, ExpenseCategoryCode, PaymentMethod } from '../../domain/types';
import { expenseInputSchema } from '../../domain/validation';
import { CategoryIcon } from '../../shared/CategoryIcon';
import { ModalShell } from '../../shared/ModalShell';

interface QuickExpenseModalProps {
  open: boolean;
  onClose: () => void;
  defaultCropId?: string;
  editingExpense?: Expense | null;
}

const PAYMENT_OPTIONS: PaymentMethod[] = ['cash', 'upi', 'bank_transfer', 'credit', 'other'];

export function QuickExpenseModal({
  open,
  onClose,
  defaultCropId,
  editingExpense,
}: QuickExpenseModalProps) {
  const { t } = useTranslation();
  const { activeCrops, activeFields, activeSeasons, categories, activityCatalog, settings } =
    useFarmData();

  const fieldsById = useMemo(
    () => new Map(activeFields.map((f) => [f.id, f])),
    [activeFields]
  );
  const seasonsById = useMemo(
    () => new Map(activeSeasons.map((s) => [s.id, s])),
    [activeSeasons]
  );

  const fallbackCropId = useMemo(() => {
    if (defaultCropId && activeCrops.some((c) => c.id === defaultCropId)) {
      return defaultCropId;
    }
    if (settings?.lastUsedCropId && activeCrops.some((c) => c.id === settings.lastUsedCropId)) {
      return settings.lastUsedCropId;
    }
    const inProgress = activeCrops.find((c) => c.status === 'in_progress');
    return inProgress?.id ?? activeCrops[0]?.id ?? '';
  }, [defaultCropId, activeCrops, settings?.lastUsedCropId]);

  const [cropId, setCropId] = useState('');
  const [categoryCode, setCategoryCode] = useState<ExpenseCategoryCode>('labour');
  const [activityDescription, setActivityDescription] = useState('');
  const [amountInr, setAmountInr] = useState('');
  const [expenseDate, setExpenseDate] = useState(todayISO());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('');
  const [vendorOrPerson, setVendorOrPerson] = useState('');
  const [notes, setNotes] = useState('');
  const [showMore, setShowMore] = useState(false);
  const [customActivityMode, setCustomActivityMode] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const suggestions = useMemo(
    () => activityCatalog.filter((a) => a.categoryCode === categoryCode),
    [activityCatalog, categoryCode]
  );

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editingExpense) {
      setCropId(editingExpense.cropId);
      setCategoryCode(editingExpense.categoryCode);
      setActivityDescription(editingExpense.activityDescription);
      const matchesChip = activityCatalog.some(
        (a) =>
          a.categoryCode === editingExpense.categoryCode &&
          a.canonicalKey === editingExpense.activityDescription.trim().toLowerCase()
      );
      setCustomActivityMode(!matchesChip);
      setAmountInr(String(editingExpense.amountInr));
      setExpenseDate(editingExpense.expenseDate);
      setPaymentMethod(editingExpense.paymentMethod);
      setQuantity(editingExpense.quantity !== undefined ? String(editingExpense.quantity) : '');
      setUnit(editingExpense.unit ?? '');
      setVendorOrPerson(editingExpense.vendorOrPerson ?? '');
      setNotes(editingExpense.notes ?? '');
      setShowMore(
        Boolean(
          editingExpense.quantity ||
            editingExpense.unit ||
            editingExpense.vendorOrPerson ||
            editingExpense.notes
        )
      );
    } else {
      setCropId(fallbackCropId);
      setCategoryCode('labour');
      setActivityDescription('');
      setCustomActivityMode(false);
      setAmountInr('');
      setExpenseDate(todayISO());
      setPaymentMethod('cash');
      setQuantity('');
      setUnit('');
      setVendorOrPerson('');
      setNotes('');
      setShowMore(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingExpense?.id, fallbackCropId]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrors({});

    const raw = {
      cropId,
      expenseDate,
      categoryCode,
      activityDescription,
      amountInr,
      quantity: quantity.trim() === '' ? undefined : quantity,
      unit,
      vendorOrPerson,
      paymentMethod,
      notes,
    };

    const parsed = expenseInputSchema.safeParse(raw);
    if (!parsed.success) {
      const nextErr: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        nextErr[key] = t(issue.message);
      }
      setErrors(nextErr);
      return;
    }

    try {
      setSaving(true);
      if (editingExpense) {
        await updateExpense(editingExpense.id, parsed.data);
      } else {
        await createExpense(parsed.data);
      }
      onClose();
    } catch (err) {
      setErrors({
        form: err instanceof Error ? t(err.message) : 'Failed to save expense',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={editingExpense ? t('expenses.editExpense') : t('expenses.quickAdd')}
    >
      {activeCrops.length === 0 ? (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-sm">
          Please add at least one Field, Season, and Crop before recording an expense.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {errors.form && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-sm font-medium">
              {errors.form}
            </div>
          )}

          {/* 1. Crop Selection */}
          <div>
            <label className="block text-sm font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
              {t('expenses.crop')} *
            </label>
            <select
              value={cropId}
              onChange={(e) => setCropId(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-base font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {activeCrops.map((crop) => {
                const field = fieldsById.get(crop.fieldId);
                const season = seasonsById.get(crop.seasonId);
                return (
                  <option key={crop.id} value={crop.id}>
                    {field?.name ?? 'Field'} · {crop.cropName}
                    {crop.cropVariety ? ` (${crop.cropVariety})` : ''} ·{' '}
                    {season?.seasonName ?? ''}
                  </option>
                );
              })}
            </select>
            {errors.cropId && <p className="text-xs text-red-600 mt-1">{errors.cropId}</p>}
          </div>

          {/* 2. Large Tap-Friendly Category Grid */}
          <div>
            <label className="block text-sm font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
              {t('expenses.category')} *
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {categories.map((cat) => {
                const selected = categoryCode === cat.code;
                return (
                  <button
                    key={cat.code}
                    type="button"
                    onClick={() => {
                      setCategoryCode(cat.code);
                      if (!editingExpense) {
                        setActivityDescription('');
                        setCustomActivityMode(false);
                      }
                    }}
                    className={`flex items-center gap-2 px-3 py-2.5 min-h-[46px] rounded-xl border text-left text-sm font-semibold transition-all ${
                      selected
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-100 dark:border-emerald-500 ring-2 ring-emerald-500/30'
                        : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/60 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                    }`}
                  >
                    <span style={{ color: cat.color }}>
                      <CategoryIcon code={cat.code} className="w-4 h-4 shrink-0" />
                    </span>
                    <span className="truncate">{t(cat.nameKey, cat.defaultLabel)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Activity Description + One-Tap Suggestion Chips + Other Option */}
          <div>
            <label className="block text-sm font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
              {t('expenses.activity')} *
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {suggestions.map((item) => {
                const active =
                  !customActivityMode &&
                  activityDescription.trim().toLowerCase() === item.canonicalKey;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setCustomActivityMode(false);
                      setActivityDescription(item.displayName);
                    }}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                      active
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-emerald-50 dark:hover:bg-stone-700'
                    }`}
                  >
                    {item.displayName}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  const wasPreset = suggestions.some(
                    (s) => s.canonicalKey === activityDescription.trim().toLowerCase()
                  );
                  if (wasPreset) setActivityDescription('');
                  setCustomActivityMode(true);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                  customActivityMode
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-stone-200/80 dark:bg-stone-800 text-stone-800 dark:text-stone-200 border-stone-300 dark:border-stone-600 hover:bg-amber-50'
                }`}
              >
                + {t('paymentMethods.other')}
              </button>
            </div>
            {(customActivityMode || Boolean(errors.activityDescription)) && (
              <input
                type="text"
                autoFocus={customActivityMode}
                value={activityDescription}
                onChange={(e) => setActivityDescription(e.target.value)}
                placeholder={t('expenses.activityPlaceholder')}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-base focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            )}
            {errors.activityDescription && (
              <p className="text-xs text-red-600 mt-1">{errors.activityDescription}</p>
            )}
          </div>

          {/* 4. Amount in INR (Large Numeric Entry) */}
          <div>
            <label className="block text-sm font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
              {t('expenses.amount')} *
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-emerald-700 dark:text-emerald-400">
                <IndianRupee className="w-5 h-5" />
              </div>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={amountInr}
                onChange={(e) => setAmountInr(e.target.value)}
                placeholder="0"
                className="w-full min-h-[54px] pl-10 pr-4 rounded-xl border-2 border-emerald-600/50 dark:border-emerald-600 bg-emerald-50/30 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-2xl font-bold focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            {errors.amountInr && (
              <p className="text-xs text-red-600 mt-1">{errors.amountInr}</p>
            )}
          </div>

          {/* 5. Date & Payment Method */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                {t('expenses.date')} *
              </label>
              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-base focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                {t('expenses.paymentMethod')}
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-base focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {PAYMENT_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {t(`paymentMethods.${m}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 6. Optional Details Toggle */}
          <button
            type="button"
            onClick={() => setShowMore((s) => !s)}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 text-sm font-semibold"
          >
            <span>{t('expenses.moreDetails')}</span>
            {showMore ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showMore && (
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                    {t('expenses.quantity')}
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="e.g. 4"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
                  />
                  {errors.quantity && (
                    <p className="text-xs text-red-600 mt-1">{errors.quantity}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                    {t('expenses.unit')}
                  </label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="bags, kg, hrs"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  {t('expenses.vendor')}
                </label>
                <input
                  type="text"
                  value={vendorOrPerson}
                  onChange={(e) => setVendorOrPerson(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  {t('expenses.notes')}
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
                />
              </div>
            </div>
          )}

          {/* Save Button */}
          <div className="pt-2 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[50px] rounded-xl border border-stone-300 dark:border-stone-700 font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-[2] min-h-[50px] rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.99] text-white font-bold text-base shadow-lg shadow-emerald-700/20 disabled:opacity-60"
            >
              {saving ? '...' : t('common.save')}
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  );
}
