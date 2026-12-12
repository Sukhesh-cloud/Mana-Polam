import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { createHarvestRecord, updateHarvestRecord } from '../../db/harvestRepository';
import { todayISO } from '../../domain/formatters';
import type { HarvestRecord, HarvestUnit } from '../../domain/types';
import { harvestInputSchema } from '../../domain/validation';
import { ModalShell } from '../../shared/ModalShell';

interface HarvestFormModalProps {
  open: boolean;
  onClose: () => void;
  cropId: string;
  editing: HarvestRecord | null;
}

export function HarvestFormModal({ open, onClose, cropId, editing }: HarvestFormModalProps) {
  const { t } = useTranslation();
  const [harvestDate, setHarvestDate] = useState(todayISO());
  const [unit, setUnit] = useState<HarvestUnit>('bags');
  const [quantity, setQuantity] = useState('');
  const [numberOfBags, setNumberOfBags] = useState('');
  const [avgWeightPerBagKg, setAvgWeightPerBagKg] = useState('75');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editing) {
      setHarvestDate(editing.harvestDate);
      setUnit(editing.unit);
      setQuantity(String(editing.quantity));
      setNumberOfBags(editing.numberOfBags !== undefined ? String(editing.numberOfBags) : '');
      setAvgWeightPerBagKg(
        editing.avgWeightPerBagKg !== undefined ? String(editing.avgWeightPerBagKg) : ''
      );
      setNotes(editing.notes ?? '');
    } else {
      setHarvestDate(todayISO());
      setUnit('bags');
      setQuantity('');
      setNumberOfBags('');
      setAvgWeightPerBagKg('75');
      setNotes('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing?.id, cropId]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    const parsed = harvestInputSchema.safeParse({
      cropId,
      harvestDate,
      quantity,
      unit,
      numberOfBags: numberOfBags.trim() === '' ? undefined : numberOfBags,
      avgWeightPerBagKg: avgWeightPerBagKg.trim() === '' ? undefined : avgWeightPerBagKg,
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
      if (editing) {
        await updateHarvestRecord(editing.id, parsed.data);
      } else {
        await createHarvestRecord(parsed.data);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={editing ? t('harvest.editHarvest') : t('harvest.recordHarvest')}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-semibold mb-1">{t('harvest.harvestDate')} *</label>
            <input
              type="date"
              value={harvestDate}
              onChange={(e) => setHarvestDate(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1">{t('harvest.unit')}</label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as HarvestUnit)}
              className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            >
              <option value="bags">{t('harvest.units.bags')}</option>
              <option value="kg">{t('harvest.units.kg')}</option>
              <option value="tonnes">{t('harvest.units.tonnes')}</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold mb-1">{t('harvest.quantity')} *</label>
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            value={quantity}
            onChange={(e) => {
              const v = e.target.value;
              setQuantity(v);
              if (unit === 'bags' && !editing) {
                setNumberOfBags(v);
              }
            }}
            placeholder="e.g. 120"
            className="w-full min-h-[48px] px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-lg font-bold"
          />
          {errors.quantity && <p className="text-xs text-red-600 mt-1">{errors.quantity}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-stone-500 mb-1">
              {t('harvest.numberOfBags')}
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={numberOfBags}
              onChange={(e) => setNumberOfBags(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-500 mb-1">
              {t('harvest.avgWeightKg')}
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={avgWeightPerBagKg}
              onChange={(e) => setAvgWeightPerBagKg(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold mb-1">{t('expenses.notes')}</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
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
    </ModalShell>
  );
}
