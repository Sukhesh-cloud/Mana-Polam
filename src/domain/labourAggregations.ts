import type {
  GroupAttendanceSessionSummary,
  LabourAttendanceEntry,
  WagePayment,
  Worker,
  WorkerLedgerSummary,
} from './types';

function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

/**
 * Computes each individual worker's earned wages, payments, advances, and outstanding balance.
 */
export function computeWorkerLedgers(
  workers: Worker[],
  attendance: LabourAttendanceEntry[],
  payments: WagePayment[]
): WorkerLedgerSummary[] {
  const activeWorkers = workers.filter((w) => !w.archivedAt);
  const activeAttendance = attendance.filter((a) => !a.archivedAt && a.workerId);
  const activePayments = payments.filter((p) => !p.archivedAt && p.workerId);

  const earnedMap = new Map<string, { earned: number; days: Set<string> }>();
  for (const entry of activeAttendance) {
    if (!entry.workerId) continue;
    const cur = earnedMap.get(entry.workerId) ?? { earned: 0, days: new Set<string>() };
    cur.earned += entry.totalWageAmount;
    cur.days.add(`${entry.attendanceDate}::${entry.id}`);
    earnedMap.set(entry.workerId, cur);
  }

  const paidMap = new Map<string, { wages: number; advances: number }>();
  for (const p of activePayments) {
    if (!p.workerId) continue;
    const cur = paidMap.get(p.workerId) ?? { wages: 0, advances: 0 };
    if (p.paymentKind === 'advance') {
      cur.advances += p.amountPaid;
    } else {
      cur.wages += p.amountPaid;
    }
    paidMap.set(p.workerId, cur);
  }

  return activeWorkers
    .map((worker) => {
      const e = earnedMap.get(worker.id);
      const p = paidMap.get(worker.id);
      const totalEarned = round2(e?.earned ?? 0);
      const wagePaymentsTotal = round2(p?.wages ?? 0);
      const advancesTotal = round2(p?.advances ?? 0);
      const totalPaid = round2(wagePaymentsTotal + advancesTotal);
      const diff = round2(totalEarned - totalPaid);

      return {
        worker,
        daysWorked: e?.days.size ?? 0,
        totalEarned,
        wagePaymentsTotal,
        advancesTotal,
        totalPaid,
        outstandingWages: diff > 0 ? diff : 0,
        advanceCredit: diff < 0 ? Math.abs(diff) : 0,
      };
    })
    .sort((a, b) => b.outstandingWages - a.outstandingWages || a.worker.name.localeCompare(b.worker.name));
}

/**
 * Groups non-individual (group-based) attendance sessions by batchGroupId (or entry id)
 * and matches wage payments against each session.
 */
export function computeGroupAttendanceSessions(
  attendance: LabourAttendanceEntry[],
  payments: WagePayment[]
): GroupAttendanceSessionSummary[] {
  const groupEntries = attendance.filter(
    (a) => !a.archivedAt && a.entryMode === 'group' && !a.workerId
  );
  const activePayments = payments.filter((p) => !p.archivedAt && !p.workerId);

  const sessionMap = new Map<string, LabourAttendanceEntry[]>();
  for (const entry of groupEntries) {
    const key = entry.batchGroupId ?? entry.id;
    const list = sessionMap.get(key) ?? [];
    list.push(entry);
    sessionMap.set(key, list);
  }

  const paidBySession = new Map<string, number>();
  for (const p of activePayments) {
    const key = p.batchGroupId ?? p.attendanceEntryId;
    if (!key) continue;
    paidBySession.set(key, (paidBySession.get(key) ?? 0) + p.amountPaid);
  }

  const summaries: GroupAttendanceSessionSummary[] = [];
  for (const [sessionKey, entries] of sessionMap.entries()) {
    const first = entries[0];
    const totalWorkers = entries.reduce((sum, e) => sum + e.workerCount, 0);
    const totalWagesEarned = round2(
      entries.reduce((sum, e) => sum + e.totalWageAmount, 0)
    );
    const amountPaid = round2(paidBySession.get(sessionKey) ?? 0);
    const outstandingWages = Math.max(0, round2(totalWagesEarned - amountPaid));

    summaries.push({
      sessionKey,
      batchGroupId: first.batchGroupId,
      attendanceDate: first.attendanceDate,
      fieldId: first.fieldId,
      seasonId: first.seasonId,
      cropId: first.cropId,
      activityDescription: first.activityDescription,
      entries,
      totalWorkers,
      totalWagesEarned,
      amountPaid,
      outstandingWages,
    });
  }

  return summaries.sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate));
}

export function computeTotalPendingWages(
  workers: Worker[],
  attendance: LabourAttendanceEntry[],
  payments: WagePayment[],
  filters?: { fieldId?: string; seasonId?: string; cropId?: string }
): number {
  const filteredAttendance = attendance.filter((a) => {
    if (a.archivedAt) return false;
    if (filters?.fieldId && filters.fieldId !== 'all' && a.fieldId !== filters.fieldId) {
      return false;
    }
    if (filters?.seasonId && filters.seasonId !== 'all' && a.seasonId !== filters.seasonId) {
      return false;
    }
    if (filters?.cropId && filters.cropId !== 'all' && a.cropId !== filters.cropId) {
      return false;
    }
    return true;
  });

  const groupSessions = computeGroupAttendanceSessions(filteredAttendance, payments);
  const groupPending = groupSessions.reduce((sum, s) => sum + s.outstandingWages, 0);

  // If field/season/crop filter is applied, approximate worker earned within filter minus overall worker paid?
  // When unfiltered (or overall farm), sum exact worker ledger outstanding.
  const hasScopeFilter = Boolean(
    (filters?.fieldId && filters.fieldId !== 'all') ||
      (filters?.seasonId && filters.seasonId !== 'all') ||
      (filters?.cropId && filters.cropId !== 'all')
  );

  if (!hasScopeFilter) {
    const workerLedgers = computeWorkerLedgers(workers, attendance, payments);
    const workerPending = workerLedgers.reduce((sum, w) => sum + w.outstandingWages, 0);
    return round2(groupPending + workerPending);
  }

  // Scoped worker pending: cap at scoped earned vs overall worker balance
  const workerLedgers = computeWorkerLedgers(workers, attendance, payments);
  const ledgerMap = new Map(workerLedgers.map((l) => [l.worker.id, l.outstandingWages]));
  const scopedEarnedByWorker = new Map<string, number>();
  for (const a of filteredAttendance) {
    if (a.workerId) {
      scopedEarnedByWorker.set(
        a.workerId,
        (scopedEarnedByWorker.get(a.workerId) ?? 0) + a.totalWageAmount
      );
    }
  }
  let scopedWorkerPending = 0;
  for (const [wid, scopedEarned] of scopedEarnedByWorker.entries()) {
    const overallOutstanding = ledgerMap.get(wid) ?? 0;
    scopedWorkerPending += Math.min(scopedEarned, overallOutstanding);
  }
  return round2(groupPending + scopedWorkerPending);
}
