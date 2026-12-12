import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { createWorker, updateWorker } from '../../db/labourRepository';
import type { Worker, WorkerType } from '../../domain/types';
import { workerInputSchema } from '../../domain/validation';
import { ModalShell } from '../../shared/ModalShell';

interface WorkerFormModalProps {
  open: boolean;
  onClose: () => void;
  editing: Worker | null;
  onCreated?: (worker: Worker) => void;
}

export function WorkerFormModal({
  open,
  onClose,
  editing,
  onCreated,
}: WorkerFormModalProps) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [workerType, setWorkerType] = useState<WorkerType>('male');
  const [defaultDailyWage, setDefaultDailyWage] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editing) {
      setName(editing.name);
      setPhone(editing.phone ?? '');
      setWorkerType(editing.workerType);
      setDefaultDailyWage(
        editing.defaultDailyWage !== undefined ? String(editing.defaultDailyWage) : ''
      );
      setNotes(editing.notes ?? '');
    } else {
      setName('');
      setPhone('');
      setWorkerType('male');
      setDefaultDailyWage('800');
      setNotes('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing?.id]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    const parsed = workerInputSchema.safeParse({
      name,
      phone,
      workerType,
      defaultDailyWage: defaultDailyWage.trim() === '' ? undefined : defaultDailyWage,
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
        await updateWorker(editing.id, parsed.data);
      } else {
        const created = await createWorker(parsed.data);
        onCreated?.(created);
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
      title={editing ? t('labour.editWorker') : t('labour.addWorker')}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-semibold mb-1">{t('labour.workerName')} *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Ramaiah"
            className="w-full min-h-[48px] px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
          />
          {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-semibold mb-1">{t('labour.workerType')}</label>
            <select
              value={workerType}
              onChange={(e) => setWorkerType(e.target.value as WorkerType)}
              className="w-full min-h-[48px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            >
              <option value="male">{t('labour.workerTypes.male')}</option>
              <option value="female">{t('labour.workerTypes.female')}</option>
              <option value="other">{t('labour.workerTypes.other')}</option>
              <option value="unspecified">{t('labour.workerTypes.unspecified')}</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1">{t('labour.defaultWage')}</label>
            <input
              type="number"
              inputMode="decimal"
              value={defaultDailyWage}
              onChange={(e) => setDefaultDailyWage(e.target.value)}
              placeholder="800"
              className="w-full min-h-[48px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold mb-1">{t('labour.phone')}</label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={t('common.optional')}
            className="w-full min-h-[46px] px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
          />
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
