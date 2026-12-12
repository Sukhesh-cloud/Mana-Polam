import {
  Archive,
  ChevronDown,
  ChevronRight,
  Edit2,
  Plus,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  archiveAttendanceSession,
  archiveWagePayment,
  archiveWorker,
} from '../../db/labourRepository';
import { useFarmData } from '../../db/useFarmData';
import { aggregateByActivity, aggregateByCrop } from '../../domain/aggregations';
import {
  computeGroupAttendanceSessions,
  computeTotalPendingWages,
  computeWorkerLedgers,
} from '../../domain/labourAggregations';
import { formatDateDisplay, formatINR } from '../../domain/formatters';
import type { Worker } from '../../domain/types';
import { EmptyState } from '../../shared/EmptyState';
import { AttendanceModal, type AttendanceEditTarget } from './AttendanceModal';
import { WagePaymentModal, type WagePaymentTarget } from './WagePaymentModal';
import { WorkerFormModal } from './WorkerFormModal';

type LabourTab = 'attendance' | 'pending' | 'workers' | 'byActivity' | 'byCrop';

export function LabourPage() {
  const { t } = useTranslation();
  const {
    fields,
    seasons,
    crops,
    activeCrops,
    activeExpenses,
    activeWorkers,
    activeAttendance,
    activeWagePayments,
  } = useFarmData();

  const [tab, setTab] = useState<LabourTab>('attendance');
  const [attendanceModalOpen, setAttendanceModalOpen] = useState(false);
  const [editingAttendance, setEditingAttendance] = useState<AttendanceEditTarget | null>(null);
  const [workerModalOpen, setWorkerModalOpen] = useState(false);
  const [editingWorker, setEditingWorker] = useState<Worker | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<WagePaymentTarget | null>(null);
  const [expandedWorkerId, setExpandedWorkerId] = useState<string | null>(null);

  const fieldsById = useMemo(() => new Map(fields.map((f) => [f.id, f])), [fields]);
  const seasonsById = useMemo(() => new Map(seasons.map((s) => [s.id, s])), [seasons]);
  const cropsById = useMemo(() => new Map(crops.map((c) => [c.id, c])), [crops]);
  const workersById = useMemo(
    () => new Map(activeWorkers.map((w) => [w.id, w])),
    [activeWorkers]
  );

  // Total labour expenditure (derived from expenses category='labour', which includes auto-posted attendance)
  const labourExpenses = useMemo(
    () => activeExpenses.filter((e) => e.categoryCode === 'labour'),
    [activeExpenses]
  );
  const totalLabourSpent = useMemo(
    () => labourExpenses.reduce((sum, e) => sum + e.amountInr, 0),
    [labourExpenses]
  );
  const totalPendingWages = useMemo(
    () => computeTotalPendingWages(activeWorkers, activeAttendance, activeWagePayments),
    [activeWorkers, activeAttendance, activeWagePayments]
  );
  const totalWagePaymentsRecorded = useMemo(
    () => activeWagePayments.reduce((sum, p) => sum + p.amountPaid, 0),
    [activeWagePayments]
  );

  const workerLedgers = useMemo(
    () => computeWorkerLedgers(activeWorkers, activeAttendance, activeWagePayments),
    [activeWorkers, activeAttendance, activeWagePayments]
  );

  const groupSessions = useMemo(
    () => computeGroupAttendanceSessions(activeAttendance, activeWagePayments),
    [activeAttendance, activeWagePayments]
  );

  const individualAttendance = useMemo(
    () => activeAttendance.filter((a) => a.entryMode === 'individual'),
    [activeAttendance]
  );

  // Unified daily attendance feed (Group sessions + Individual entries sorted newest first)
  const dailyFeed = useMemo(() => {
    const items: (
      | { kind: 'group'; date: string; session: (typeof groupSessions)[number] }
      | { kind: 'individual'; date: string; entry: (typeof individualAttendance)[number] }
    )[] = [
      ...groupSessions.map((session) => ({
        kind: 'group' as const,
        date: session.attendanceDate,
        session,
      })),
      ...individualAttendance.map((entry) => ({
        kind: 'individual' as const,
        date: entry.attendanceDate,
        entry,
      })),
    ];
    return items.sort((a, b) => b.date.localeCompare(a.date));
  }, [groupSessions, individualAttendance]);

  const labourByActivity = useMemo(
    () => aggregateByActivity(labourExpenses, fieldsById),
    [labourExpenses, fieldsById]
  );

  const labourByCrop = useMemo(
    () => aggregateByCrop(labourExpenses, activeCrops, fieldsById, seasonsById),
    [labourExpenses, activeCrops, fieldsById, seasonsById]
  );

  const pendingGroupSessions = useMemo(
    () => groupSessions.filter((s) => s.outstandingWages > 0),
    [groupSessions]
  );
  const pendingWorkerLedgers = useMemo(
    () => workerLedgers.filter((w) => w.outstandingWages > 0),
    [workerLedgers]
  );

  const tabs: { id: LabourTab; label: string }[] = [
    { id: 'attendance', label: t('labour.tabs.attendance') },
    { id: 'pending', label: `${t('labour.tabs.pending')} (${pendingGroupSessions.length + pendingWorkerLedgers.length})` },
    { id: 'workers', label: t('labour.tabs.workers') },
    { id: 'byActivity', label: t('labour.tabs.byActivity') },
    { id: 'byCrop', label: t('labour.tabs.byCrop') },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('labour.title')}</h1>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
            {t('labour.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingWorker(null);
              setWorkerModalOpen(true);
            }}
            className="min-h-[44px] px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm font-semibold flex items-center gap-1.5"
          >
            <UserPlus className="w-4 h-4" />
            <span>{t('labour.addWorker')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingAttendance(null);
              setAttendanceModalOpen(true);
            }}
            className="min-h-[46px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>{t('labour.recordAttendance')}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl bg-emerald-700 text-white shadow-sm">
          <div className="text-xs text-emerald-100">{t('labour.totalLabourSpent')}</div>
          <div className="text-2xl font-extrabold mt-1">{formatINR(totalLabourSpent)}</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
          <div className="text-xs text-stone-500">{t('labour.pendingWages')}</div>
          <div
            className={`text-2xl font-extrabold mt-1 ${
              totalPendingWages > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {formatINR(totalPendingWages)}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
          <div className="text-xs text-stone-500">{t('labour.totalPaid')}</div>
          <div className="text-2xl font-extrabold mt-1">{formatINR(totalWagePaymentsRecorded)}</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap border transition ${
              tab === item.id
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: DAILY ATTENDANCE */}
      {tab === 'attendance' && (
        <div className="space-y-3">
          {dailyFeed.length === 0 ? (
            <EmptyState
              icon={<Users className="w-6 h-6" />}
              title={t('common.noData')}
              action={
                <button
                  type="button"
                  onClick={() => setAttendanceModalOpen(true)}
                  className="min-h-[46px] px-5 rounded-xl bg-emerald-700 text-white font-bold text-sm"
                >
                  + {t('labour.recordAttendance')}
                </button>
              }
            />
          ) : (
            dailyFeed.map((item) => {
              if (item.kind === 'group') {
                const s = item.session;
                const field = fieldsById.get(s.fieldId);
                const crop = cropsById.get(s.cropId);
                const status =
                  s.outstandingWages === 0
                    ? 'paid'
                    : s.amountPaid > 0
                    ? 'partial'
                    : 'pending';

                return (
                  <div
                    key={s.sessionKey}
                    className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-base">{s.activityDescription}</span>
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-stone-100 dark:bg-stone-800">
                            {t('labour.mode.group')} · {t('labour.workersCount', { count: s.totalWorkers })}
                          </span>
                          <PaymentPill status={status} />
                        </div>
                        <div className="text-xs text-stone-500 mt-0.5">
                          {formatDateDisplay(s.attendanceDate)} · {field?.name} ({crop?.cropName})
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-base font-extrabold">{formatINR(s.totalWagesEarned)}</div>
                        {s.outstandingWages > 0 && (
                          <div className="text-xs font-semibold text-amber-600">
                            {t('labour.outstanding')}: {formatINR(s.outstandingWages)}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 text-xs">
                      {s.entries.map((row) => (
                        <span
                          key={row.id}
                          className="px-2.5 py-1 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                        >
                          {t(`labour.workerTypes.${row.workerType}`)}: <strong>{row.workerCount}</strong> ×{' '}
                          {formatINR(row.wagePerWorker)} = <strong>{formatINR(row.totalWageAmount)}</strong>
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      {s.outstandingWages > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPaymentTarget({
                              label: `${field?.name ?? ''} · ${s.activityDescription} (${formatDateDisplay(s.attendanceDate)})`,
                              batchGroupId: s.batchGroupId,
                              attendanceEntryId: s.batchGroupId ? undefined : s.entries[0]?.id,
                              suggestedAmount: s.outstandingWages,
                              defaultKind: 'wage_payment',
                            })
                          }
                          className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          <span>{t('labour.payNow')}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAttendance({
                            kind: 'group',
                            sessionKey: s.sessionKey,
                            isBatch: Boolean(s.batchGroupId),
                            entries: s.entries,
                          });
                          setAttendanceModalOpen(true);
                        }}
                        aria-label={t('common.edit')}
                        className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(t('common.confirmArchive'))) {
                            void archiveAttendanceSession(
                              s.sessionKey,
                              Boolean(s.batchGroupId)
                            );
                          }
                        }}
                        aria-label={t('common.archive')}
                        className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-500 hover:text-amber-700"
                      >
                        <Archive className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              }

              const e = item.entry;
              const field = fieldsById.get(e.fieldId);
              const crop = cropsById.get(e.cropId);
              const worker = e.workerId ? workersById.get(e.workerId) : undefined;
              return (
                <div
                  key={e.id}
                  className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm sm:text-base">
                        {worker?.name ?? e.workerNameSnapshot ?? 'Worker'} · {e.activityDescription}
                      </span>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300">
                        {t('labour.mode.individual')}
                      </span>
                    </div>
                    <div className="text-xs text-stone-500 mt-0.5">
                      {formatDateDisplay(e.attendanceDate)} · {field?.name} ({crop?.cropName})
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-extrabold text-base">{formatINR(e.totalWageAmount)}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAttendance({ kind: 'individual', entry: e });
                        setAttendanceModalOpen(true);
                      }}
                      aria-label={t('common.edit')}
                      className="p-2 rounded-xl text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(t('common.confirmArchive'))) {
                          void archiveAttendanceSession(e.id, false);
                        }
                      }}
                      aria-label={t('common.archive')}
                      className="p-2 rounded-xl text-stone-400 hover:text-amber-700"
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: PENDING WAGES REPORT */}
      {tab === 'pending' && (
        <div className="space-y-3">
          {pendingGroupSessions.length === 0 && pendingWorkerLedgers.length === 0 ? (
            <EmptyState
              icon={<Wallet className="w-6 h-6" />}
              title="All wages settled!"
              description="There are no pending wage balances right now."
            />
          ) : (
            <>
              {pendingGroupSessions.map((s) => {
                const field = fieldsById.get(s.fieldId);
                return (
                  <div
                    key={s.sessionKey}
                    className="rounded-2xl bg-white dark:bg-stone-900 border border-amber-300/70 dark:border-amber-800 p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-sm sm:text-base">
                        {field?.name} · {s.activityDescription}
                      </div>
                      <div className="text-xs text-stone-500">
                        {formatDateDisplay(s.attendanceDate)} · {t('labour.earned')}:{' '}
                        {formatINR(s.totalWagesEarned)} · {t('labour.paid')}:{' '}
                        {formatINR(s.amountPaid)}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="text-xs text-stone-500">{t('labour.outstanding')}</div>
                        <div className="font-extrabold text-amber-600 dark:text-amber-400">
                          {formatINR(s.outstandingWages)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPaymentTarget({
                            label: `${field?.name ?? ''} · ${s.activityDescription}`,
                            batchGroupId: s.batchGroupId,
                            attendanceEntryId: s.batchGroupId ? undefined : s.entries[0]?.id,
                            suggestedAmount: s.outstandingWages,
                            defaultKind: 'wage_payment',
                          })
                        }
                        className="min-h-[42px] px-3.5 rounded-xl bg-emerald-700 text-white text-xs font-bold"
                      >
                        {t('labour.payNow')}
                      </button>
                    </div>
                  </div>
                );
              })}

              {pendingWorkerLedgers.map((wl) => (
                <div
                  key={wl.worker.id}
                  className="rounded-2xl bg-white dark:bg-stone-900 border border-amber-300/70 dark:border-amber-800 p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-sm sm:text-base">{wl.worker.name}</div>
                    <div className="text-xs text-stone-500">
                      {t('labour.earned')}: {formatINR(wl.totalEarned)} · {t('labour.paid')}:{' '}
                      {formatINR(wl.totalPaid)}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="text-xs text-stone-500">{t('labour.outstanding')}</div>
                      <div className="font-extrabold text-amber-600 dark:text-amber-400">
                        {formatINR(wl.outstandingWages)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPaymentTarget({
                          label: wl.worker.name,
                          workerId: wl.worker.id,
                          suggestedAmount: wl.outstandingWages,
                          defaultKind: 'wage_payment',
                        })
                      }
                      className="min-h-[42px] px-3.5 rounded-xl bg-emerald-700 text-white text-xs font-bold"
                    >
                      {t('labour.payNow')}
                    </button>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {/* TAB 3: WORKERS DIRECTORY & ADVANCES + ATTENDANCE HISTORY */}
      {tab === 'workers' && (
        <div className="space-y-3">
          {workerLedgers.length === 0 ? (
            <EmptyState
              icon={<UserPlus className="w-6 h-6" />}
              title={t('common.noData')}
              action={
                <button
                  type="button"
                  onClick={() => {
                    setEditingWorker(null);
                    setWorkerModalOpen(true);
                  }}
                  className="min-h-[46px] px-5 rounded-xl bg-emerald-700 text-white font-bold text-sm"
                >
                  + {t('labour.addWorker')}
                </button>
              }
            />
          ) : (
            workerLedgers.map((wl) => {
              const expanded = expandedWorkerId === wl.worker.id;
              const history = activeAttendance.filter((a) => a.workerId === wl.worker.id);
              return (
                <div
                  key={wl.worker.id}
                  className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 overflow-hidden"
                >
                  <div className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedWorkerId(expanded ? null : wl.worker.id)
                        }
                        className="text-left flex items-center gap-2 min-w-0"
                      >
                        {expanded ? (
                          <ChevronDown className="w-4 h-4 text-stone-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
                        )}
                        <div>
                          <div className="font-bold text-base">{wl.worker.name}</div>
                          <div className="text-xs text-stone-500">
                            {t(`labour.workerTypes.${wl.worker.workerType}`)} ·{' '}
                            {t('labour.daysWorked', { count: wl.daysWorked })}
                            {wl.worker.phone ? ` · ${wl.worker.phone}` : ''}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingWorker(wl.worker);
                            setWorkerModalOpen(true);
                          }}
                          className="p-2 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(t('common.confirmArchive'))) {
                              void archiveWorker(wl.worker.id);
                            }
                          }}
                          className="p-2 rounded-lg text-stone-500 hover:text-amber-700"
                        >
                          <Archive className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center py-2 px-3 rounded-xl bg-stone-50 dark:bg-stone-800/50 text-xs">
                      <div>
                        <div className="text-stone-500">{t('labour.earned')}</div>
                        <div className="font-bold text-sm">{formatINR(wl.totalEarned)}</div>
                      </div>
                      <div>
                        <div className="text-stone-500">{t('labour.paid')}</div>
                        <div className="font-bold text-sm">{formatINR(wl.totalPaid)}</div>
                      </div>
                      <div>
                        <div className="text-stone-500">
                          {wl.advanceCredit > 0
                            ? t('labour.advanceCredit')
                            : t('labour.outstanding')}
                        </div>
                        <div
                          className={`font-extrabold text-sm ${
                            wl.outstandingWages > 0
                              ? 'text-amber-600'
                              : wl.advanceCredit > 0
                              ? 'text-sky-600'
                              : 'text-emerald-700'
                          }`}
                        >
                          {formatINR(
                            wl.advanceCredit > 0 ? wl.advanceCredit : wl.outstandingWages
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setPaymentTarget({
                            label: wl.worker.name,
                            workerId: wl.worker.id,
                            suggestedAmount: wl.outstandingWages,
                            defaultKind: wl.outstandingWages > 0 ? 'wage_payment' : 'advance',
                          })
                        }
                        className="min-h-[40px] px-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 text-xs font-bold flex items-center gap-1.5"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>
                          {wl.outstandingWages > 0
                            ? t('labour.payNow')
                            : t('labour.giveAdvance')}
                        </span>
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="px-4 py-3 border-t border-stone-100 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/30 space-y-1.5">
                      <div className="text-[11px] font-bold uppercase text-stone-500">
                        {t('crops.detail.labourHistory')} ({history.length})
                      </div>
                      {history.length === 0 ? (
                        <p className="text-xs text-stone-500">{t('common.noData')}</p>
                      ) : (
                        history.map((h) => (
                          <div key={h.id} className="flex justify-between text-xs py-1">
                            <span>
                              {formatDateDisplay(h.attendanceDate)} ·{' '}
                              {fieldsById.get(h.fieldId)?.name} · {h.activityDescription}
                            </span>
                            <span className="font-bold">{formatINR(h.totalWageAmount)}</span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 4: ACTIVITY-WISE LABOUR EXPENDITURE */}
      {tab === 'byActivity' && (
        <div className="space-y-2.5">
          {labourByActivity.length === 0 ? (
            <EmptyState icon={<Users className="w-6 h-6" />} title={t('common.noData')} />
          ) : (
            labourByActivity.map((act) => (
              <div
                key={act.key}
                className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-bold text-base">{act.displayName}</div>
                    <div className="text-xs text-stone-500">
                      {t('expenses.fieldsCount', { count: act.fieldCount })} ·{' '}
                      {t('expenses.entriesCount', { count: act.count })}
                    </div>
                  </div>
                  <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-400">
                    {formatINR(act.totalAmount)}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {act.fieldBreakdown.map((fb) => (
                    <span
                      key={fb.fieldId}
                      className="text-xs px-2.5 py-1 rounded-lg bg-stone-50 dark:bg-stone-800"
                    >
                      {fb.fieldName}: <strong>{formatINR(fb.totalAmount)}</strong>
                    </span>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 5: CROP-WISE LABOUR EXPENDITURE + RECENT PAYMENTS */}
      {tab === 'byCrop' && (
        <div className="space-y-5">
          <div className="space-y-2.5">
            {labourByCrop.length === 0 ? (
              <EmptyState icon={<Users className="w-6 h-6" />} title={t('common.noData')} />
            ) : (
              labourByCrop.map((c) => (
                <div
                  key={c.cropId}
                  className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 flex items-center justify-between"
                >
                  <div>
                    <div className="font-bold text-sm sm:text-base">
                      {c.fieldName} · {c.cropName}
                      {c.cropVariety ? ` (${c.cropVariety})` : ''}
                    </div>
                    <div className="text-xs text-stone-500">
                      {c.seasonName} · {t('expenses.entriesCount', { count: c.count })}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-extrabold text-base">{formatINR(c.totalAmount)}</div>
                    <div className="text-xs text-stone-500">{formatINR(c.costPerAcre)} /ac</div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Payment Ledger */}
          <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 space-y-3">
            <h2 className="font-bold text-sm sm:text-base">{t('labour.recentPayments')}</h2>
            {activeWagePayments.length === 0 ? (
              <p className="text-xs text-stone-500">{t('common.noData')}</p>
            ) : (
              <div className="divide-y divide-stone-100 dark:divide-stone-800">
                {activeWagePayments.map((p) => {
                  const worker = p.workerId ? workersById.get(p.workerId) : undefined;
                  return (
                    <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                      <div>
                        <div className="font-semibold">
                          {worker ? worker.name : t('labour.mode.group')} ·{' '}
                          <span className="text-xs font-normal text-stone-500">
                            {t(`labour.paymentKind.${p.paymentKind}`)}
                          </span>
                        </div>
                        <div className="text-xs text-stone-500">
                          {formatDateDisplay(p.paymentDate)} · {t(`paymentMethods.${p.paymentMethod}`)}
                          {p.notes ? ` · ${p.notes}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-bold text-emerald-700 dark:text-emerald-400">
                          {formatINR(p.amountPaid)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPaymentTarget({
                              label: worker ? worker.name : t('labour.mode.group'),
                              workerId: p.workerId,
                              attendanceEntryId: p.attendanceEntryId,
                              batchGroupId: p.batchGroupId,
                              suggestedAmount: p.amountPaid,
                              defaultKind: p.paymentKind,
                              editingPayment: p,
                            })
                          }
                          aria-label={t('common.edit')}
                          className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(t('common.confirmArchive'))) {
                              void archiveWagePayment(p.id);
                            }
                          }}
                          aria-label={t('common.archive')}
                          className="p-1.5 rounded-lg text-stone-400 hover:text-amber-700"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <AttendanceModal
        open={attendanceModalOpen}
        onClose={() => {
          setAttendanceModalOpen(false);
          setEditingAttendance(null);
        }}
        editingTarget={editingAttendance}
      />

      <WorkerFormModal
        open={workerModalOpen}
        onClose={() => setWorkerModalOpen(false)}
        editing={editingWorker}
      />

      <WagePaymentModal
        open={Boolean(paymentTarget)}
        onClose={() => setPaymentTarget(null)}
        target={paymentTarget}
      />
    </div>
  );
}

function PaymentPill({ status }: { status: 'paid' | 'partial' | 'pending' }) {
  const { t } = useTranslation();
  const style =
    status === 'paid'
      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
      : status === 'partial'
      ? 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200'
      : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200';
  return (
    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${style}`}>
      {t(`labour.paymentStatus.${status}`)}
    </span>
  );
}
