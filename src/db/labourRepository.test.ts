import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  computeGroupAttendanceSessions,
  computeTotalPendingWages,
  computeWorkerLedgers,
} from '../domain/labourAggregations';
import { ManaPolamDB } from './database';
import {
  archiveAttendanceSession,
  createWorker,
  recordGroupAttendance,
  recordIndividualAttendance,
  recordWagePayment,
  updateGroupAttendanceSession,
  updateIndividualAttendance,
  updateWagePayment,
} from './labourRepository';
import { archiveExpense, clearAllUserData, initializeDatabase } from './repository';

let testDb: ManaPolamDB;

beforeEach(async () => {
  testDb = new ManaPolamDB(`test_labour_${Math.random().toString(36).slice(2)}`);
  await initializeDatabase(testDb);
});

describe('Stage 3: Labour Attendance & Wage Payment Workflows', () => {
  it('records group attendance (8 Male @ 800 + 12 Female @ 500 = 12,400), auto-posts to expenses, and settles wages without double-counting', async () => {
    const beforeExpenses = await testDb.expenses
      .filter((e) => !e.archivedAt)
      .toArray();
    const beforeLabourTotal = beforeExpenses
      .filter((e) => e.categoryCode === 'labour')
      .reduce((s, e) => s + e.amountInr, 0);

    const { batchGroupId } = await recordGroupAttendance(
      {
        attendanceDate: '2026-12-13',
        cropId: 'crp-east-dal-2026',
        activityDescription: 'Transplantation',
        rows: [
          { workerType: 'male', workerCount: 8, wagePerWorker: 800 },
          { workerType: 'female', workerCount: 12, wagePerWorker: 500 },
        ],
        remarks: 'Main east plot',
        paymentMethod: 'cash',
      },
      testDb
    );

    const afterExpenses = await testDb.expenses
      .filter((e) => !e.archivedAt)
      .toArray();
    const afterLabourTotal = afterExpenses
      .filter((e) => e.categoryCode === 'labour')
      .reduce((s, e) => s + e.amountInr, 0);

    // Labour expenditure automatically increased by ₹12,400
    expect(afterLabourTotal - beforeLabourTotal).toBe(12400);

    // Group session pending balance is ₹12,400
    const allAttendance = await testDb.labourAttendance.toArray();
    const allPayments = await testDb.wagePayments.toArray();
    const session = computeGroupAttendanceSessions(allAttendance, allPayments).find(
      (s) => s.batchGroupId === batchGroupId
    );
    expect(session?.totalWorkers).toBe(20);
    expect(session?.totalWagesEarned).toBe(12400);
    expect(session?.outstandingWages).toBe(12400);

    // Record partial wage payment of ₹5,000
    await recordWagePayment(
      {
        paymentDate: '2026-12-13',
        paymentKind: 'wage_payment',
        batchGroupId,
        amountPaid: 5000,
        paymentMethod: 'cash',
        notes: 'First installment',
      },
      testDb
    );

    // CRITICAL: Wage payment MUST NOT create additional expenses
    const expensesAfterPayment = await testDb.expenses
      .filter((e) => !e.archivedAt)
      .toArray();
    expect(expensesAfterPayment.length).toBe(afterExpenses.length);
    const labourTotalAfterPayment = expensesAfterPayment
      .filter((e) => e.categoryCode === 'labour')
      .reduce((s, e) => s + e.amountInr, 0);
    expect(labourTotalAfterPayment).toBe(afterLabourTotal);

    // Pending balance drops to ₹7,400
    const updatedPayments = await testDb.wagePayments.toArray();
    const updatedSession = computeGroupAttendanceSessions(allAttendance, updatedPayments).find(
      (s) => s.batchGroupId === batchGroupId
    );
    expect(updatedSession?.amountPaid).toBe(5000);
    expect(updatedSession?.outstandingWages).toBe(7400);
  });

  it('tracks individual worker attendance, advances, and net pending wages accurately', async () => {
    await clearAllUserData(testDb);

    // Recreate minimal crop for isolated ledger test
    const now = new Date().toISOString();
    await testDb.fields.add({
      id: 'f-1',
      fieldCode: 'FLD-1',
      name: 'Test Field',
      village: 'Village',
      totalAcreage: 2,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    await testDb.seasons.add({
      id: 's-1',
      fieldId: 'f-1',
      templateCode: 'dalava',
      seasonName: 'Dalava 2026',
      calendarYear: 2026,
      yearLabel: '2026',
      startDate: '2026-11-01',
      endDate: '2027-04-30',
      status: 'active',
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    await testDb.crops.add({
      id: 'c-1',
      fieldId: 'f-1',
      seasonId: 's-1',
      cropName: 'Paddy',
      cultivatedAcreage: 2,
      cultivationStartDate: '2026-11-05',
      status: 'in_progress',
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    const worker = await createWorker(
      { name: 'Venkatesh', workerType: 'male', defaultDailyWage: 800, phone: '', notes: '' },
      testDb
    );

    // Give ₹1,000 advance before work
    await recordWagePayment(
      {
        paymentDate: '2026-12-01',
        paymentKind: 'advance',
        workerId: worker.id,
        amountPaid: 1000,
        paymentMethod: 'upi',
      },
      testDb
    );

    // Advance does NOT count as expense yet
    expect(await testDb.expenses.count()).toBe(0);

    let ledger = computeWorkerLedgers(
      await testDb.workers.toArray(),
      await testDb.labourAttendance.toArray(),
      await testDb.wagePayments.toArray()
    )[0];
    expect(ledger.advanceCredit).toBe(1000);
    expect(ledger.outstandingWages).toBe(0);

    // Day 1 work: ₹800 earned -> advance credit drops to ₹200
    await recordIndividualAttendance(
      {
        attendanceDate: '2026-12-02',
        cropId: 'c-1',
        workerId: worker.id,
        activityDescription: 'Irrigation Check',
        wagePerWorker: 800,
        paymentMethod: 'cash',
      },
      testDb
    );

    // Day 2 work: ₹800 earned -> total earned ₹1,600 - ₹1,000 advance = ₹600 pending
    await recordIndividualAttendance(
      {
        attendanceDate: '2026-12-03',
        cropId: 'c-1',
        workerId: worker.id,
        activityDescription: 'Bund Repair',
        wagePerWorker: 800,
        paymentMethod: 'cash',
      },
      testDb
    );

    const workers = await testDb.workers.toArray();
    const attendance = await testDb.labourAttendance.toArray();
    const payments = await testDb.wagePayments.toArray();
    ledger = computeWorkerLedgers(workers, attendance, payments)[0];

    expect(ledger.daysWorked).toBe(2);
    expect(ledger.totalEarned).toBe(1600);
    expect(ledger.advancesTotal).toBe(1000);
    expect(ledger.outstandingWages).toBe(600);
    expect(ledger.advanceCredit).toBe(0);
    expect(computeTotalPendingWages(workers, attendance, payments)).toBe(600);
    expect(await testDb.expenses.count()).toBe(2);
  });

  it('archives linked auto-posted expenses when an attendance session is archived', async () => {
    const { batchGroupId } = await recordGroupAttendance(
      {
        attendanceDate: '2026-12-13',
        cropId: 'crp-north-dal-2026',
        activityDescription: 'Spraying',
        rows: [{ workerType: 'male', workerCount: 3, wagePerWorker: 900 }],
        paymentMethod: 'cash',
      },
      testDb
    );

    const activeBefore = await testDb.expenses.filter((e) => !e.archivedAt).count();
    await archiveAttendanceSession(batchGroupId, true, testDb);
    const activeAfter = await testDb.expenses.filter((e) => !e.archivedAt).count();

    expect(activeBefore - activeAfter).toBe(1);
  });

  it('edits group attendance, updates linked expenses, and removes deleted paid attendance from totals & payments', async () => {
    await clearAllUserData(testDb);
    const now = new Date().toISOString();
    await testDb.fields.add({
      id: 'f-1',
      fieldCode: 'FLD-1',
      name: 'East Field',
      village: 'Village',
      totalAcreage: 4,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    await testDb.seasons.add({
      id: 's-1',
      fieldId: 'f-1',
      templateCode: 'dalava',
      seasonName: 'Dalava 2026',
      calendarYear: 2026,
      yearLabel: '2026',
      startDate: '2026-11-01',
      endDate: '2027-04-30',
      status: 'active',
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    await testDb.crops.add({
      id: 'c-1',
      fieldId: 'f-1',
      seasonId: 's-1',
      cropName: 'Paddy',
      cultivatedAcreage: 4,
      cultivationStartDate: '2026-11-05',
      status: 'in_progress',
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    // 1. Create ₹800 Land preparation (1 person, paid) -> delete it -> verify 0 total, 0 paid
    const first = await recordGroupAttendance(
      {
        attendanceDate: '2026-12-12',
        cropId: 'c-1',
        activityDescription: 'Land preparation',
        rows: [{ workerType: 'male', workerCount: 1, wagePerWorker: 800 }],
        immediatePaidAmount: 800,
        paymentMethod: 'cash',
      },
      testDb
    );

    await archiveAttendanceSession(first.batchGroupId, true, testDb);
    expect(await testDb.expenses.filter((e) => !e.archivedAt).count()).toBe(0);
    expect(await testDb.wagePayments.filter((p) => !p.archivedAt).count()).toBe(0);

    // 2. Add ₹4,000 paid wage, then edit it to ₹4,500
    const second = await recordGroupAttendance(
      {
        attendanceDate: '2026-12-13',
        cropId: 'c-1',
        activityDescription: 'Transplantation',
        rows: [{ workerType: 'male', workerCount: 5, wagePerWorker: 800 }],
        immediatePaidAmount: 4000,
        paymentMethod: 'cash',
      },
      testDb
    );

    await updateGroupAttendanceSession(
      second.batchGroupId,
      true,
      {
        attendanceDate: '2026-12-13',
        cropId: 'c-1',
        activityDescription: 'Transplantation',
        rows: [{ workerType: 'male', workerCount: 5, wagePerWorker: 900 }],
        paymentMethod: 'cash',
      },
      testDb
    );

    const activeExps = await testDb.expenses.filter((e) => !e.archivedAt).toArray();
    expect(activeExps).toHaveLength(1);
    expect(activeExps[0].amountInr).toBe(4500);

    // Edit wage payment too
    const pay = (await testDb.wagePayments.filter((p) => !p.archivedAt).toArray())[0];
    await updateWagePayment(
      pay.id,
      {
        paymentDate: '2026-12-13',
        paymentKind: 'wage_payment',
        batchGroupId: second.batchGroupId,
        amountPaid: 4500,
        paymentMethod: 'upi',
      },
      testDb
    );
    const updatedPay = await testDb.wagePayments.get(pay.id);
    expect(updatedPay?.amountPaid).toBe(4500);

    // 3. Individual edit + archiving linked expense syncs back to attendance
    const worker = await createWorker(
      { name: 'Ravi', workerType: 'male', defaultDailyWage: 800 },
      testDb
    );
    const ind = await recordIndividualAttendance(
      {
        attendanceDate: '2026-12-13',
        cropId: 'c-1',
        workerId: worker.id,
        activityDescription: 'Weeding',
        wagePerWorker: 800,
        paymentMethod: 'cash',
      },
      testDb
    );
    await updateIndividualAttendance(
      ind.id,
      {
        attendanceDate: '2026-12-13',
        cropId: 'c-1',
        workerId: worker.id,
        activityDescription: 'Weeding',
        wagePerWorker: 1000,
        paymentMethod: 'cash',
      },
      testDb
    );
    const indExp = await testDb.expenses
      .filter((e) => !e.archivedAt && e.sourceAttendanceId === ind.id)
      .first();
    expect(indExp?.amountInr).toBe(1000);

    await archiveExpense(indExp!.id, testDb);
    const archivedInd = await testDb.labourAttendance.get(ind.id);
    expect(archivedInd?.archivedAt).toBeTruthy();
  });
});
