import { Plus, Users } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  recordGroupAttendance,
  recordIndividualAttendance,
  updateGroupAttendanceSession,
  updateIndividualAttendance,
} from '../../db/labourRepository';
import { useFarmData } from '../../db/useFarmData';
import { formatINR, todayISO } from '../../domain/formatters';
import type {
  AttendanceEntryMode,
  LabourAttendanceEntry,
  PaymentMethod,
  WorkerType,
} from '../../domain/types';
import {
  groupAttendanceInputSchema,
  individualAttendanceInputSchema,
} from '../../domain/validation';
import { ModalShell } from '../../shared/ModalShell';
import { WorkerFormModal } from './WorkerFormModal';

export type AttendanceEditTarget =
  | {
      kind: 'group';
      sessionKey: string;
      isBatch: boolean;
      entries: LabourAttendanceEntry[];
    }
  | {
      kind: 'individual';
      entry: LabourAttendanceEntry;
    };

interface AttendanceModalProps {
  open: boolean;
  onClose: () => void;
  defaultCropId?: string;
  editingTarget?: AttendanceEditTarget | null;
}

type ImmediatePayOption = 'later' | 'full' | 'partial';

export function AttendanceModal({
  open,
  onClose,
  defaultCropId,
  editingTarget,
}: AttendanceModalProps) {
  const { t } = useTranslation();
  const { activeCrops, activeFields, activeSeasons, activeWorkers, activityCatalog, settings } =
    useFarmData();

  const fieldsById = useMemo(
    () => new Map(activeFields.map((f) => [f.id, f])),
    [activeFields]
  );
  const seasonsById = useMemo(
    () => new Map(activeSeasons.map((s) => [s.id, s])),
    [activeSeasons]
  );

  const labourActivities = useMemo(
    () => activityCatalog.filter((a) => a.categoryCode === 'labour'),
    [activityCatalog]
  );

  const fallbackCropId = useMemo(() => {
    if (defaultCropId && activeCrops.some((c) => c.id === defaultCropId)) {
      return defaultCropId;
    }
    if (settings?.lastUsedCropId && activeCrops.some((c) => c.id === settings.lastUsedCropId)) {
      return settings.lastUsedCropId;
    }
    return activeCrops.find((c) => c.status === 'in_progress')?.id ?? activeCrops[0]?.id ?? '';
  }, [defaultCropId, activeCrops, settings?.lastUsedCropId]);

  const [mode, setMode] = useState<AttendanceEntryMode>('group');
  const [attendanceDate, setAttendanceDate] = useState(todayISO());
  const [cropId, setCropId] = useState('');
  const [activityDescription, setActivityDescription] = useState('');
  const [remarks, setRemarks] = useState('');

  // Group rows
  const [maleCount, setMaleCount] = useState('');
  const [maleWage, setMaleWage] = useState('800');
  const [femaleCount, setFemaleCount] = useState('');
  const [femaleWage, setFemaleWage] = useState('500');
  const [otherCount, setOtherCount] = useState('');
  const [otherWage, setOtherWage] = useState('600');

  // Individual worker
  const [workerId, setWorkerId] = useState('');
  const [individualWage, setIndividualWage] = useState('800');
  const [quickWorkerOpen, setQuickWorkerOpen] = useState(false);

  // Immediate Payment Option
  const [payOption, setPayOption] = useState<ImmediatePayOption>('later');
  const [partialPaid, setPartialPaid] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [customActivityMode, setCustomActivityMode] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editingTarget?.kind === 'group') {
      const first = editingTarget.entries[0];
      setMode('group');
      setAttendanceDate(first.attendanceDate);
      setCropId(first.cropId);
      setActivityDescription(first.activityDescription);
      setRemarks(first.remarks ?? '');
      const male = editingTarget.entries.find((e) => e.workerType === 'male');
      const female = editingTarget.entries.find((e) => e.workerType === 'female');
      const other = editingTarget.entries.find(
        (e) => e.workerType === 'other' || e.workerType === 'unspecified'
      );
      setMaleCount(male ? String(male.workerCount) : '');
      setMaleWage(male ? String(male.wagePerWorker) : '800');
      setFemaleCount(female ? String(female.workerCount) : '');
      setFemaleWage(female ? String(female.wagePerWorker) : '500');
      setOtherCount(other ? String(other.workerCount) : '');
      setOtherWage(other ? String(other.wagePerWorker) : '600');
      setPayOption('later');
      setPartialPaid('');
      const matchesChip = labourActivities.some(
        (a) => a.canonicalKey === first.activityDescription.trim().toLowerCase()
      );
      setCustomActivityMode(!matchesChip);
    } else if (editingTarget?.kind === 'individual') {
      const e = editingTarget.entry;
      setMode('individual');
      setAttendanceDate(e.attendanceDate);
      setCropId(e.cropId);
      setActivityDescription(e.activityDescription);
      setRemarks(e.remarks ?? '');
      setWorkerId(e.workerId ?? '');
      setIndividualWage(String(e.wagePerWorker));
      setPayOption('later');
      setPartialPaid('');
      const matchesChip = labourActivities.some(
        (a) => a.canonicalKey === e.activityDescription.trim().toLowerCase()
      );
      setCustomActivityMode(!matchesChip);
    } else {
      setMode('group');
      setAttendanceDate(todayISO());
      setCropId(fallbackCropId);
      setActivityDescription('');
      setCustomActivityMode(false);
      setRemarks('');
      setMaleCount('');
      setMaleWage('800');
      setFemaleCount('');
      setFemaleWage('500');
      setOtherCount('');
      setOtherWage('600');
      const firstWorker = activeWorkers[0];
      setWorkerId(firstWorker?.id ?? '');
      setIndividualWage(
        firstWorker?.defaultDailyWage !== undefined ? String(firstWorker.defaultDailyWage) : '800'
      );
      setPayOption('later');
      setPartialPaid('');
      setPaymentMethod('cash');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    fallbackCropId,
    editingTarget?.kind,
    editingTarget?.kind === 'group' ? editingTarget.sessionKey : editingTarget?.entry.id,
  ]);

  const groupTotal = useMemo(() => {
    const m = (Number(maleCount) || 0) * (Number(maleWage) || 0);
    const f = (Number(femaleCount) || 0) * (Number(femaleWage) || 0);
    const o = (Number(otherCount) || 0) * (Number(otherWage) || 0);
    return Math.round((m + f + o) * 100) / 100;
  }, [maleCount, maleWage, femaleCount, femaleWage, otherCount, otherWage]);

  const activeTotal = mode === 'group' ? groupTotal : Number(individualWage) || 0;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrors({});

    const immediatePaidAmount =
      payOption === 'full'
        ? activeTotal
        : payOption === 'partial'
        ? Number(partialPaid) || 0
        : undefined;

    if (mode === 'group') {
      const rows: { workerType: WorkerType; workerCount: number; wagePerWorker: number }[] = [];
      if ((Number(maleCount) || 0) > 0) {
        rows.push({
          workerType: 'male',
          workerCount: Number(maleCount),
          wagePerWorker: Number(maleWage) || 0,
        });
      }
      if ((Number(femaleCount) || 0) > 0) {
        rows.push({
          workerType: 'female',
          workerCount: Number(femaleCount),
          wagePerWorker: Number(femaleWage) || 0,
        });
      }
      if ((Number(otherCount) || 0) > 0) {
        rows.push({
          workerType: 'other',
          workerCount: Number(otherCount),
          wagePerWorker: Number(otherWage) || 0,
        });
      }

      const parsed = groupAttendanceInputSchema.safeParse({
        attendanceDate,
        cropId,
        activityDescription,
        rows,
        remarks,
        immediatePaidAmount,
        paymentMethod,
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
        if (editingTarget?.kind === 'group') {
          await updateGroupAttendanceSession(
            editingTarget.sessionKey,
            editingTarget.isBatch,
            parsed.data
          );
        } else {
          await recordGroupAttendance(parsed.data);
        }
        onClose();
      } finally {
        setSaving(false);
      }
      return;
    }

    // Individual mode
    const parsed = individualAttendanceInputSchema.safeParse({
      attendanceDate,
      cropId,
      workerId,
      activityDescription,
      wagePerWorker: individualWage,
      remarks,
      immediatePaidAmount,
      paymentMethod,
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
      if (editingTarget?.kind === 'individual') {
        await updateIndividualAttendance(editingTarget.entry.id, parsed.data);
      } else {
        await recordIndividualAttendance(parsed.data);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <ModalShell
        open={open}
        onClose={onClose}
        title={
          editingTarget ? `${t('common.edit')} · ${t('labour.recordAttendance')}` : t('labour.recordAttendance')
        }
      >
        {activeCrops.length === 0 ? (
          <div className="p-4 rounded-xl bg-amber-50 text-amber-900 text-sm">
            Please create at least one Field, Season, and Crop before recording attendance.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Group vs Individual Toggle (locked while editing) */}
            {!editingTarget && (
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-stone-100 dark:bg-stone-800">
                {(['group', 'individual'] as AttendanceEntryMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setErrors({});
                      setMode(m);
                    }}
                    className={`min-h-[42px] rounded-lg text-sm font-bold transition ${
                      mode === m
                        ? 'bg-white dark:bg-stone-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                        : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    {t(`labour.mode.${m}`)}
                  </button>
                ))}
              </div>
            )}

            {/* Date & Crop */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold mb-1">{t('expenses.date')} *</label>
                <input
                  type="date"
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1">{t('expenses.crop')} *</label>
                <select
                  value={cropId}
                  onChange={(e) => setCropId(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
                >
                  {activeCrops.map((c) => (
                    <option key={c.id} value={c.id}>
                      {fieldsById.get(c.fieldId)?.name} · {c.cropName} (
                      {seasonsById.get(c.seasonId)?.seasonName})
                    </option>
                  ))}
                </select>
                {errors.cropId && <p className="text-xs text-red-600 mt-1">{errors.cropId}</p>}
              </div>
            </div>

            {/* Activity Description + Chips + Other */}
            <div>
              <label className="block text-sm font-semibold mb-1">{t('expenses.activity')} *</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {labourActivities.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => {
                      setCustomActivityMode(false);
                      setActivityDescription(act.displayName);
                    }}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                      !customActivityMode &&
                      activityDescription.trim().toLowerCase() === act.canonicalKey
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-stone-100 dark:bg-stone-800 border-stone-200 dark:border-stone-700'
                    }`}
                  >
                    {act.displayName}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    const wasPreset = labourActivities.some(
                      (a) => a.canonicalKey === activityDescription.trim().toLowerCase()
                    );
                    if (wasPreset) setActivityDescription('');
                    setCustomActivityMode(true);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border ${
                    customActivityMode
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-stone-200/80 dark:bg-stone-800 border-stone-300 dark:border-stone-600'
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
                  placeholder="e.g. Transplantation, Weeding"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                />
              )}
              {errors.activityDescription && (
                <p className="text-xs text-red-600 mt-1">{errors.activityDescription}</p>
              )}
            </div>

            {/* Mode-Specific Inputs */}
            {mode === 'group' ? (
              <div className="space-y-2.5">
                <GroupRowInput
                  label={t('labour.workerTypes.male')}
                  count={maleCount}
                  wage={maleWage}
                  onCountChange={setMaleCount}
                  onWageChange={setMaleWage}
                  countLabel={t('labour.workerCount')}
                  wageLabel={t('labour.wagePerWorker')}
                />
                <GroupRowInput
                  label={t('labour.workerTypes.female')}
                  count={femaleCount}
                  wage={femaleWage}
                  onCountChange={setFemaleCount}
                  onWageChange={setFemaleWage}
                  countLabel={t('labour.workerCount')}
                  wageLabel={t('labour.wagePerWorker')}
                />
                <GroupRowInput
                  label={t('labour.workerTypes.other')}
                  count={otherCount}
                  wage={otherWage}
                  onCountChange={setOtherCount}
                  onWageChange={setOtherWage}
                  countLabel={t('labour.workerCount')}
                  wageLabel={t('labour.wagePerWorker')}
                />
                {errors.rows && <p className="text-xs text-red-600">{errors.rows}</p>}
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-sm font-semibold">{t('labour.selectWorker')} *</label>
                    <button
                      type="button"
                      onClick={() => setQuickWorkerOpen(true)}
                      className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('labour.addWorker')}</span>
                    </button>
                  </div>
                  <select
                    value={workerId}
                    onChange={(e) => {
                      const wid = e.target.value;
                      setWorkerId(wid);
                      const w = activeWorkers.find((wk) => wk.id === wid);
                      if (w?.defaultDailyWage !== undefined) {
                        setIndividualWage(String(w.defaultDailyWage));
                      }
                    }}
                    className="w-full min-h-[48px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                  >
                    <option value="">-- {t('labour.selectWorker')} --</option>
                    {activeWorkers.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({t(`labour.workerTypes.${w.workerType}`)})
                      </option>
                    ))}
                  </select>
                  {errors.workerId && (
                    <p className="text-xs text-red-600 mt-1">{errors.workerId}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-semibold mb-1">
                    {t('labour.wagePerWorker')} *
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={individualWage}
                    onChange={(e) => setIndividualWage(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-lg font-bold"
                  />
                  {errors.wagePerWorker && (
                    <p className="text-xs text-red-600 mt-1">{errors.wagePerWorker}</p>
                  )}
                </div>
              </div>
            )}

            {/* Live Total Wage Banner */}
            <div className="p-3.5 rounded-xl bg-emerald-700 text-white flex items-center justify-between">
              <span className="text-sm font-semibold flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-300" />
                {t('labour.totalWage')}
              </span>
              <span className="text-xl font-extrabold">{formatINR(activeTotal)}</span>
            </div>

            {/* Immediate Wage Payment Option (Create mode only) */}
            {!editingTarget && (
              <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-stone-500">
                {t('labour.immediatePay')}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['later', t('labour.payLater')],
                    ['full', t('labour.payFull')],
                    ['partial', t('labour.payPartial')],
                  ] as const
                ).map(([opt, label]) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setPayOption(opt)}
                    className={`py-2 px-2 rounded-lg text-xs font-bold border ${
                      payOption === opt
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {payOption !== 'later' && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  {payOption === 'partial' && (
                    <input
                      type="number"
                      inputMode="decimal"
                      value={partialPaid}
                      onChange={(e) => setPartialPaid(e.target.value)}
                      placeholder="Amount ₹"
                      className="min-h-[42px] px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm font-bold"
                    />
                  )}
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className={`min-h-[42px] px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm ${
                      payOption === 'full' ? 'col-span-2' : ''
                    }`}
                  >
                    <option value="cash">{t('paymentMethods.cash')}</option>
                    <option value="upi">{t('paymentMethods.upi')}</option>
                    <option value="bank_transfer">{t('paymentMethods.bank_transfer')}</option>
                  </select>
                </div>
              )}
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold mb-1">{t('labour.remarks')}</label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={t('common.optional')}
                className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
              />
            </div>

            <div className="flex gap-3 pt-1">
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

      <WorkerFormModal
        open={quickWorkerOpen}
        onClose={() => setQuickWorkerOpen(false)}
        editing={null}
        onCreated={(w) => {
          setWorkerId(w.id);
          if (w.defaultDailyWage !== undefined) {
            setIndividualWage(String(w.defaultDailyWage));
          }
        }}
      />
    </>
  );
}

function GroupRowInput({
  label,
  count,
  wage,
  onCountChange,
  onWageChange,
  countLabel,
  wageLabel,
}: {
  label: string;
  count: string;
  wage: string;
  onCountChange: (v: string) => void;
  onWageChange: (v: string) => void;
  countLabel: string;
  wageLabel: string;
}) {
  const subtotal = (Number(count) || 0) * (Number(wage) || 0);
  return (
    <div className="p-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/40 space-y-2">
      <div className="flex items-center justify-between text-xs font-bold">
        <span>{label}</span>
        <span className="text-emerald-700 dark:text-emerald-400">{formatINR(subtotal)}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-[11px] text-stone-500 block mb-0.5">{countLabel}</label>
          <input
            type="number"
            inputMode="numeric"
            min="0"
            value={count}
            onChange={(e) => onCountChange(e.target.value)}
            placeholder="0"
            className="w-full min-h-[42px] px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-bold"
          />
        </div>
        <div>
          <label className="text-[11px] text-stone-500 block mb-0.5">{wageLabel}</label>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            value={wage}
            onChange={(e) => onWageChange(e.target.value)}
            className="w-full min-h-[42px] px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-bold"
          />
        </div>
      </div>
    </div>
  );
}
