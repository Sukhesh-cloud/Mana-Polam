import { AlertTriangle } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { createCrop, updateCrop } from '../../db/repository';
import { useFarmData } from '../../db/useFarmData';
import { todayISO } from '../../domain/formatters';
import type { Crop, CropStatus, Season } from '../../domain/types';
import { cropInputSchema } from '../../domain/validation';
import { ModalShell } from '../../shared/ModalShell';

interface CropFormModalProps {
  open: boolean;
  onClose: () => void;
  editing: Crop | null;
  defaultSeason: Season | null;
}

export function CropFormModal({ open, onClose, editing, defaultSeason }: CropFormModalProps) {
  const { t } = useTranslation();
  const { activeFields, activeSeasons, activeCrops } = useFarmData();

  const [seasonId, setSeasonId] = useState('');
  const [cropName, setCropName] = useState('Paddy');
  const [cropVariety, setCropVariety] = useState('');
  const [cultivatedAcreage, setCultivatedAcreage] = useState('');
  const [cultivationStartDate, setCultivationStartDate] = useState(todayISO());
  const [sowingDate, setSowingDate] = useState('');
  const [expectedHarvestDate, setExpectedHarvestDate] = useState('');
  const [actualHarvestDate, setActualHarvestDate] = useState('');
  const [status, setStatus] = useState<CropStatus>('in_progress');
  const [remarks, setRemarks] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const fieldsById = useMemo(
    () => new Map(activeFields.map((f) => [f.id, f])),
    [activeFields]
  );

  const selectedSeason = useMemo(
    () => activeSeasons.find((s) => s.id === seasonId) ?? defaultSeason,
    [activeSeasons, seasonId, defaultSeason]
  );
  const selectedField = selectedSeason ? fieldsById.get(selectedSeason.fieldId) : undefined;

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editing) {
      setSeasonId(editing.seasonId);
      setCropName(editing.cropName);
      setCropVariety(editing.cropVariety ?? '');
      setCultivatedAcreage(String(editing.cultivatedAcreage));
      setCultivationStartDate(editing.cultivationStartDate);
      setSowingDate(editing.sowingDate ?? '');
      setExpectedHarvestDate(editing.expectedHarvestDate ?? '');
      setActualHarvestDate(editing.actualHarvestDate ?? '');
      setStatus(editing.status);
      setRemarks(editing.remarks ?? '');
    } else {
      const targetSeason = defaultSeason ?? activeSeasons[0] ?? null;
      const targetField = targetSeason ? fieldsById.get(targetSeason.fieldId) : undefined;
      setSeasonId(targetSeason?.id ?? '');
      setCropName('Paddy');
      setCropVariety('');
      setCultivatedAcreage(targetField ? String(targetField.totalAcreage) : '');
      setCultivationStartDate(targetSeason?.startDate ?? todayISO());
      setSowingDate('');
      setExpectedHarvestDate(targetSeason?.endDate ?? '');
      setActualHarvestDate('');
      setStatus('in_progress');
      setRemarks('');
    }
    // Initialize only when modal opens or the target record changes, never on keystroke re-renders
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing?.id, defaultSeason?.id]);

  const acreageWarning = useMemo(() => {
    if (!selectedField || !selectedSeason) return null;
    const entered = Number(cultivatedAcreage) || 0;
    if (entered <= 0) return null;
    const otherCropsSum = activeCrops
      .filter((c) => c.seasonId === selectedSeason.id && c.id !== editing?.id)
      .reduce((sum, c) => sum + c.cultivatedAcreage, 0);
    const total = otherCropsSum + entered;
    if (total > selectedField.totalAcreage) {
      return t('crops.acreageWarning', {
        total: total.toFixed(2),
        field: selectedField.totalAcreage,
      });
    }
    return null;
  }, [selectedField, selectedSeason, cultivatedAcreage, activeCrops, editing?.id, t]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    const parsed = cropInputSchema.safeParse({
      fieldId: selectedSeason?.fieldId ?? '',
      seasonId,
      cropName,
      cropVariety,
      cultivatedAcreage,
      cultivationStartDate,
      sowingDate,
      expectedHarvestDate,
      actualHarvestDate,
      status,
      remarks,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        next[String(issue.path[0] ?? 'form')] = t(issue.message);
      }
      setErrors(next);
      return;
    }

    if (editing) {
      await updateCrop(editing.id, parsed.data);
    } else {
      await createCrop(parsed.data);
    }
    onClose();
  }

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={editing ? t('crops.editCrop') : t('crops.addCrop')}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-semibold mb-1">{t('seasons.title')} *</label>
          <select
            value={seasonId}
            onChange={(e) => setSeasonId(e.target.value)}
            className="w-full min-h-[48px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
          >
            {activeSeasons.map((s) => (
              <option key={s.id} value={s.id}>
                {fieldsById.get(s.fieldId)?.name ?? 'Field'} · {s.seasonName}
              </option>
            ))}
          </select>
          {errors.seasonId && <p className="text-xs text-red-600 mt-1">{errors.seasonId}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-semibold mb-1">{t('crops.cropName')} *</label>
            <input
              type="text"
              value={cropName}
              onChange={(e) => setCropName(e.target.value)}
              placeholder="Paddy"
              className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
            {errors.cropName && <p className="text-xs text-red-600 mt-1">{errors.cropName}</p>}
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1">{t('crops.cropVariety')}</label>
            <input
              type="text"
              value={cropVariety}
              onChange={(e) => setCropVariety(e.target.value)}
              placeholder="BPT 5204 / MTU 1010"
              className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-semibold mb-1">
              {t('crops.cultivatedAcreage')} *
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={cultivatedAcreage}
              onChange={(e) => setCultivatedAcreage(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
            {errors.cultivatedAcreage && (
              <p className="text-xs text-red-600 mt-1">{errors.cultivatedAcreage}</p>
            )}
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1">{t('crops.status')}</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as CropStatus)}
              className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            >
              <option value="planned">{t('status.planned')}</option>
              <option value="in_progress">{t('status.in_progress')}</option>
              <option value="harvested">{t('status.harvested')}</option>
              <option value="completed">{t('status.completed')}</option>
            </select>
          </div>
        </div>

        {acreageWarning && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 text-xs font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{acreageWarning}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">
              {t('crops.cultivationStartDate')} *
            </label>
            <input
              type="date"
              value={cultivationStartDate}
              onChange={(e) => setCultivationStartDate(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{t('crops.sowingDate')}</label>
            <input
              type="date"
              value={sowingDate}
              onChange={(e) => setSowingDate(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">
              {t('crops.expectedHarvestDate')}
            </label>
            <input
              type="date"
              value={expectedHarvestDate}
              onChange={(e) => setExpectedHarvestDate(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">
              {t('crops.actualHarvestDate')}
            </label>
            <input
              type="date"
              value={actualHarvestDate}
              onChange={(e) => setActualHarvestDate(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
            />
            {errors.actualHarvestDate && (
              <p className="text-xs text-red-600 mt-1">{errors.actualHarvestDate}</p>
            )}
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold mb-1">{t('crops.remarks')}</label>
          <textarea
            rows={2}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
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
            className="flex-[2] min-h-[48px] rounded-xl bg-emerald-700 text-white font-bold"
          >
            {t('common.save')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
