import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { createSaleRecord, updateSaleRecord } from '../../db/harvestRepository';
import { formatINR, todayISO } from '../../domain/formatters';
import type { HarvestRecord, HarvestUnit, SaleRecord } from '../../domain/types';
import { saleInputSchema } from '../../domain/validation';
import { ModalShell } from '../../shared/ModalShell';

interface SaleFormModalProps {
  open: boolean;
  onClose: () => void;
  cropId: string;
  harvests: HarvestRecord[];
  editing: SaleRecord | null;
}

export function SaleFormModal({
  open,
  onClose,
  cropId,
  harvests,
  editing,
}: SaleFormModalProps) {
  const { t } = useTranslation();
  const [saleDate, setSaleDate] = useState(todayISO());
  const [harvestId, setHarvestId] = useState('');
  const [unit, setUnit] = useState<HarvestUnit>('bags');
  const [quantitySold, setQuantitySold] = useState('');
  const [pricePerUnit, setPricePerUnit] = useState('');
  const [transportationCharges, setTransportationCharges] = useState('0');
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editing) {
      setSaleDate(editing.saleDate);
      setHarvestId(editing.harvestId ?? '');
      setUnit(editing.unit);
      setQuantitySold(String(editing.quantitySold));
      setPricePerUnit(String(editing.pricePerUnit));
      setTransportationCharges(String(editing.transportationCharges));
      setBuyerName(editing.buyerName ?? '');
      setBuyerPhone(editing.buyerPhone ?? '');
      setNotes(editing.notes ?? '');
    } else {
      const latestHarvest = harvests[0];
      setSaleDate(todayISO());
      setHarvestId(latestHarvest?.id ?? '');
      setUnit(latestHarvest?.unit ?? 'bags');
      setQuantitySold(latestHarvest ? String(latestHarvest.quantity) : '');
      setPricePerUnit('');
      setTransportationCharges('0');
      setBuyerName('');
      setBuyerPhone('');
      setNotes('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing?.id, cropId]);

  const gross = useMemo(
    () => (Number(quantitySold) || 0) * (Number(pricePerUnit) || 0),
    [quantitySold, pricePerUnit]
  );
  const net = useMemo(
    () => gross - (Number(transportationCharges) || 0),
    [gross, transportationCharges]
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    const parsed = saleInputSchema.safeParse({
      cropId,
      harvestId,
      saleDate,
      quantitySold,
      unit,
      pricePerUnit,
      transportationCharges: transportationCharges.trim() === '' ? 0 : transportationCharges,
      buyerName,
      buyerPhone,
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
        await updateSaleRecord(editing.id, parsed.data);
      } else {
        await createSaleRecord(parsed.data);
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
      title={editing ? t('harvest.editSale') : t('harvest.recordSale')}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-semibold mb-1">{t('harvest.saleDate')} *</label>
            <input
              type="date"
              value={saleDate}
              onChange={(e) => setSaleDate(e.target.value)}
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

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-semibold mb-1">{t('harvest.quantitySold')} *</label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={quantitySold}
              onChange={(e) => setQuantitySold(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 font-bold"
            />
            {errors.quantitySold && (
              <p className="text-xs text-red-600 mt-1">{errors.quantitySold}</p>
            )}
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1">{t('harvest.pricePerUnit')} *</label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={pricePerUnit}
              onChange={(e) => setPricePerUnit(e.target.value)}
              placeholder="e.g. 1750"
              className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 font-bold"
            />
            {errors.pricePerUnit && (
              <p className="text-xs text-red-600 mt-1">{errors.pricePerUnit}</p>
            )}
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold mb-1">
            {t('harvest.transportCharges')}
          </label>
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            value={transportationCharges}
            onChange={(e) => setTransportationCharges(e.target.value)}
            className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
          />
        </div>

        <div className="p-3.5 rounded-xl bg-emerald-700 text-white flex items-center justify-between text-sm">
          <div>
            <div className="text-emerald-100 text-xs">
              {t('harvest.grossRevenue')}: {formatINR(gross)}
            </div>
            <div className="font-bold">{t('harvest.netRevenue')}</div>
          </div>
          <div className="text-xl font-extrabold">{formatINR(net)}</div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-stone-500 mb-1">
              {t('harvest.buyerName')}
            </label>
            <input
              type="text"
              value={buyerName}
              onChange={(e) => setBuyerName(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-500 mb-1">
              {t('harvest.buyerPhone')}
            </label>
            <input
              type="tel"
              value={buyerPhone}
              onChange={(e) => setBuyerPhone(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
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
