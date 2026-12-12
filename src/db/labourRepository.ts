import { generateId, normalizeActivityText } from '../domain/formatters';
import type {
  LabourAttendanceEntry,
  SyncOutboxItem,
  WagePayment,
  Worker,
  Expense,
} from '../domain/types';
import {
  groupAttendanceInputSchema,
  individualAttendanceInputSchema,
  wagePaymentInputSchema,
  workerInputSchema,
  type GroupAttendanceInput,
  type IndividualAttendanceInput,
  type WagePaymentInput,
  type WorkerInput,
} from '../domain/validation';
import { db, type ManaPolamDB } from './database';

function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

async function queueLabourOutbox(
  database: ManaPolamDB,
  entityType: SyncOutboxItem['entityType'],
  entityId: string,
  operation: SyncOutboxItem['operation'],
  clientTxId: string,
  payload: unknown
): Promise<void> {
  await database.syncOutbox.put({
    id: generateId(),
    entityType,
    entityId,
    operation,
    clientTxId,
    payload,
    createdAt: new Date().toISOString(),
    status: 'pending',
  });
}

// ---------------- WORKERS ----------------

export async function createWorker(
  input: WorkerInput,
  database: ManaPolamDB = db
): Promise<Worker> {
  const parsed = workerInputSchema.parse(input);
  const now = new Date().toISOString();
  const worker: Worker = {
    id: generateId(),
    name: parsed.name,
    phone: parsed.phone || undefined,
    workerType: parsed.workerType,
    defaultDailyWage: parsed.defaultDailyWage,
    notes: parsed.notes || undefined,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await database.transaction('rw', [database.workers, database.syncOutbox], async () => {
    await database.workers.add(worker);
    await queueLabourOutbox(database, 'worker', worker.id, 'upsert', generateId(), worker);
  });

  return worker;
}

export async function updateWorker(
  id: string,
  input: WorkerInput,
  database: ManaPolamDB = db
): Promise<Worker> {
  const parsed = workerInputSchema.parse(input);
  const existing = await database.workers.get(id);
  if (!existing) throw new Error('errors.notFound');

  const updated: Worker = {
    ...existing,
    name: parsed.name,
    phone: parsed.phone || undefined,
    workerType: parsed.workerType,
    defaultDailyWage: parsed.defaultDailyWage,
    notes: parsed.notes || undefined,
    updatedAt: new Date().toISOString(),
  };

  await database.transaction('rw', [database.workers, database.syncOutbox], async () => {
    await database.workers.put(updated);
    await queueLabourOutbox(database, 'worker', updated.id, 'upsert', generateId(), updated);
  });

  return updated;
}

export async function archiveWorker(id: string, database: ManaPolamDB = db): Promise<void> {
  const existing = await database.workers.get(id);
  if (!existing) return;
  const archived: Worker = {
    ...existing,
    archivedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await database.transaction('rw', [database.workers, database.syncOutbox], async () => {
    await database.workers.put(archived);
    await queueLabourOutbox(database, 'worker', archived.id, 'archive', generateId(), archived);
  });
}

// ---------------- ATTENDANCE (AUTO-POSTS TO LABOUR EXPENSES) ----------------

function buildAttendanceExpense(
  entry: LabourAttendanceEntry,
  expenseId: string,
  expenseCode: string,
  now: string,
  paymentMethod: Expense['paymentMethod']
): Expense {
  return {
    id: expenseId,
    expenseCode,
    cropId: entry.cropId,
    fieldId: entry.fieldId,
    seasonId: entry.seasonId,
    expenseDate: entry.attendanceDate,
    categoryCode: 'labour',
    activityDescription: entry.activityDescription,
    activityNormalized: entry.activityNormalized,
    amountInr: entry.totalWageAmount,
    quantity: entry.workerCount,
    unit: 'workers',
    vendorOrPerson: entry.workerNameSnapshot,
    paymentMethod,
    notes: entry.remarks,
    sourceType: 'labour_attendance',
    sourceAttendanceId: entry.id,
    clientTxId: generateId(),
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Records a group attendance session (e.g., 8 Male @ ₹800 + 12 Female @ ₹500).
 * Automatically creates corresponding Labour expense entries and, if paid immediately,
 * records a WagePayment without creating duplicate expenses.
 */
export async function recordGroupAttendance(
  input: GroupAttendanceInput,
  database: ManaPolamDB = db
): Promise<{ entries: LabourAttendanceEntry[]; batchGroupId: string }> {
  const parsed = groupAttendanceInputSchema.parse(input);
  const crop = await database.crops.get(parsed.cropId);
  if (!crop) throw new Error('validation.cropRequired');

  const now = new Date().toISOString();
  const batchGroupId = generateId();
  const normalized = normalizeActivityText(parsed.activityDescription);
  const entries: LabourAttendanceEntry[] = [];
  const expensesToSave: Expense[] = [];
  let totalSessionWage = 0;

  const existingExpenseCount = await database.expenses.count();
  let seq = existingExpenseCount;

  for (const row of parsed.rows) {
    const totalWageAmount = round2(row.workerCount * row.wagePerWorker);
    totalSessionWage = round2(totalSessionWage + totalWageAmount);

    const entry: LabourAttendanceEntry = {
      id: generateId(),
      attendanceDate: parsed.attendanceDate,
      fieldId: crop.fieldId,
      seasonId: crop.seasonId,
      cropId: crop.id,
      activityDescription: parsed.activityDescription.trim(),
      activityNormalized: normalized,
      entryMode: 'group',
      workerType: row.workerType,
      workerCount: row.workerCount,
      wagePerWorker: round2(row.wagePerWorker),
      totalWageAmount,
      batchGroupId,
      remarks: parsed.remarks || undefined,
      clientTxId: generateId(),
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    entries.push(entry);

    if (totalWageAmount > 0) {
      seq += 1;
      const expCode = `LAB-${parsed.attendanceDate.replace(/-/g, '')}-${String(seq).padStart(3, '0')}`;
      const payMethod =
        parsed.immediatePaidAmount && parsed.immediatePaidAmount >= totalSessionWage
          ? parsed.paymentMethod
          : 'credit';
      expensesToSave.push(
        buildAttendanceExpense(entry, generateId(), expCode, now, payMethod)
      );
    }
  }

  await database.transaction(
    'rw',
    [
      database.labourAttendance,
      database.expenses,
      database.wagePayments,
      database.activityCatalog,
      database.syncOutbox,
    ],
    async () => {
      await database.labourAttendance.bulkAdd(entries);
      for (const e of entries) {
        await queueLabourOutbox(database, 'labour_attendance', e.id, 'upsert', e.clientTxId, e);
      }

      if (expensesToSave.length > 0) {
        await database.expenses.bulkAdd(expensesToSave);
        for (const exp of expensesToSave) {
          await queueLabourOutbox(database, 'expense', exp.id, 'upsert', exp.clientTxId, exp);
        }
      }

      // Ensure activity suggestion is available
      const existingAct = await database.activityCatalog
        .where('categoryCode')
        .equals('labour')
        .filter((a) => a.canonicalKey === normalized)
        .first();
      if (!existingAct) {
        await database.activityCatalog.add({
          id: generateId(),
          categoryCode: 'labour',
          canonicalKey: normalized,
          displayName: parsed.activityDescription.trim(),
          isPredefined: false,
        });
      }

      // Optional immediate wage settlement (never creates extra expenses)
      if (parsed.immediatePaidAmount && parsed.immediatePaidAmount > 0) {
        const payment: WagePayment = {
          id: generateId(),
          paymentDate: parsed.attendanceDate,
          paymentKind: 'wage_payment',
          batchGroupId,
          amountPaid: round2(parsed.immediatePaidAmount),
          paymentMethod: parsed.paymentMethod,
          notes: parsed.remarks || 'Paid at attendance entry',
          clientTxId: generateId(),
          archivedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        await database.wagePayments.add(payment);
        await queueLabourOutbox(
          database,
          'wage_payment',
          payment.id,
          'upsert',
          payment.clientTxId,
          payment
        );
      }
    }
  );

  return { entries, batchGroupId };
}

/**
 * Records an individual worker's daily attendance and auto-posts a Labour expense.
 */
export async function recordIndividualAttendance(
  input: IndividualAttendanceInput,
  database: ManaPolamDB = db
): Promise<LabourAttendanceEntry> {
  const parsed = individualAttendanceInputSchema.parse(input);
  const crop = await database.crops.get(parsed.cropId);
  if (!crop) throw new Error('validation.cropRequired');
  const worker = await database.workers.get(parsed.workerId);
  if (!worker) throw new Error('validation.workerRequired');

  const now = new Date().toISOString();
  const normalized = normalizeActivityText(parsed.activityDescription);
  const wage = round2(parsed.wagePerWorker);

  const entry: LabourAttendanceEntry = {
    id: generateId(),
    attendanceDate: parsed.attendanceDate,
    fieldId: crop.fieldId,
    seasonId: crop.seasonId,
    cropId: crop.id,
    activityDescription: parsed.activityDescription.trim(),
    activityNormalized: normalized,
    entryMode: 'individual',
    workerId: worker.id,
    workerNameSnapshot: worker.name,
    workerType: worker.workerType,
    workerCount: 1,
    wagePerWorker: wage,
    totalWageAmount: wage,
    remarks: parsed.remarks || undefined,
    clientTxId: generateId(),
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const existingExpenseCount = await database.expenses.count();
  const expCode = `LAB-${parsed.attendanceDate.replace(/-/g, '')}-${String(existingExpenseCount + 1).padStart(3, '0')}`;
  const expense =
    wage > 0
      ? buildAttendanceExpense(
          entry,
          generateId(),
          expCode,
          now,
          parsed.immediatePaidAmount && parsed.immediatePaidAmount >= wage
            ? parsed.paymentMethod
            : 'credit'
        )
      : null;

  await database.transaction(
    'rw',
    [
      database.labourAttendance,
      database.expenses,
      database.wagePayments,
      database.activityCatalog,
      database.syncOutbox,
    ],
    async () => {
      await database.labourAttendance.add(entry);
      await queueLabourOutbox(
        database,
        'labour_attendance',
        entry.id,
        'upsert',
        entry.clientTxId,
        entry
      );

      if (expense) {
        await database.expenses.add(expense);
        await queueLabourOutbox(database, 'expense', expense.id, 'upsert', expense.clientTxId, expense);
      }

      const existingAct = await database.activityCatalog
        .where('categoryCode')
        .equals('labour')
        .filter((a) => a.canonicalKey === normalized)
        .first();
      if (!existingAct) {
        await database.activityCatalog.add({
          id: generateId(),
          categoryCode: 'labour',
          canonicalKey: normalized,
          displayName: parsed.activityDescription.trim(),
          isPredefined: false,
        });
      }

      if (parsed.immediatePaidAmount && parsed.immediatePaidAmount > 0) {
        const payment: WagePayment = {
          id: generateId(),
          paymentDate: parsed.attendanceDate,
          paymentKind: 'wage_payment',
          workerId: worker.id,
          attendanceEntryId: entry.id,
          amountPaid: round2(parsed.immediatePaidAmount),
          paymentMethod: parsed.paymentMethod,
          notes: parsed.remarks || undefined,
          clientTxId: generateId(),
          archivedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        await database.wagePayments.add(payment);
        await queueLabourOutbox(
          database,
          'wage_payment',
          payment.id,
          'upsert',
          payment.clientTxId,
          payment
        );
      }
    }
  );

  return entry;
}

/**
 * Updates an existing Group Attendance session (date, crop, activity, worker rows, remarks)
 * and synchronizes its auto-posted Labour expense entries.
 */
export async function updateGroupAttendanceSession(
  sessionKey: string,
  isBatch: boolean,
  input: GroupAttendanceInput,
  database: ManaPolamDB = db
): Promise<void> {
  const parsed = groupAttendanceInputSchema.parse(input);
  const crop = await database.crops.get(parsed.cropId);
  if (!crop) throw new Error('validation.cropRequired');

  const existingEntries = (
    isBatch
      ? await database.labourAttendance.where('batchGroupId').equals(sessionKey).toArray()
      : await database.labourAttendance.where('id').equals(sessionKey).toArray()
  ).filter((e) => !e.archivedAt);

  if (existingEntries.length === 0) throw new Error('errors.notFound');

  const now = new Date().toISOString();
  const batchGroupId = existingEntries[0].batchGroupId ?? generateId();
  const normalized = normalizeActivityText(parsed.activityDescription);
  const existingIds = new Set(existingEntries.map((e) => e.id));

  const newEntries: LabourAttendanceEntry[] = [];
  const newExpenses: Expense[] = [];
  const existingExpenseCount = await database.expenses.count();
  let seq = existingExpenseCount;

  for (const row of parsed.rows) {
    const totalWageAmount = round2(row.workerCount * row.wagePerWorker);
    const entry: LabourAttendanceEntry = {
      id: generateId(),
      attendanceDate: parsed.attendanceDate,
      fieldId: crop.fieldId,
      seasonId: crop.seasonId,
      cropId: crop.id,
      activityDescription: parsed.activityDescription.trim(),
      activityNormalized: normalized,
      entryMode: 'group',
      workerType: row.workerType,
      workerCount: row.workerCount,
      wagePerWorker: round2(row.wagePerWorker),
      totalWageAmount,
      batchGroupId,
      remarks: parsed.remarks || undefined,
      clientTxId: generateId(),
      archivedAt: null,
      createdAt: existingEntries[0].createdAt,
      updatedAt: now,
    };
    newEntries.push(entry);

    if (totalWageAmount > 0) {
      seq += 1;
      const expCode = `LAB-${parsed.attendanceDate.replace(/-/g, '')}-${String(seq).padStart(3, '0')}`;
      newExpenses.push(buildAttendanceExpense(entry, generateId(), expCode, now, 'credit'));
    }
  }

  await database.transaction(
    'rw',
    [database.labourAttendance, database.expenses, database.wagePayments, database.syncOutbox],
    async () => {
      // Archive superseded rows & their linked expenses
      for (const old of existingEntries) {
        const archived = { ...old, archivedAt: now, updatedAt: now };
        await database.labourAttendance.put(archived);
        await queueLabourOutbox(
          database,
          'labour_attendance',
          archived.id,
          'archive',
          generateId(),
          archived
        );
      }

      const oldExpenses = await database.expenses
        .filter((exp) => Boolean(exp.sourceAttendanceId && existingIds.has(exp.sourceAttendanceId)))
        .toArray();
      for (const exp of oldExpenses) {
        const archivedExp = { ...exp, archivedAt: now, updatedAt: now };
        await database.expenses.put(archivedExp);
        await queueLabourOutbox(
          database,
          'expense',
          archivedExp.id,
          'archive',
          generateId(),
          archivedExp
        );
      }

      // Migrate any wage payments tied to the old single entry id onto the batchGroupId
      const tiedPayments = await database.wagePayments
        .filter(
          (p) =>
            !p.archivedAt &&
            Boolean(p.attendanceEntryId && existingIds.has(p.attendanceEntryId))
        )
        .toArray();
      for (const p of tiedPayments) {
        const updatedPay: WagePayment = {
          ...p,
          attendanceEntryId: undefined,
          batchGroupId,
          updatedAt: now,
        };
        await database.wagePayments.put(updatedPay);
      }

      await database.labourAttendance.bulkAdd(newEntries);
      for (const e of newEntries) {
        await queueLabourOutbox(database, 'labour_attendance', e.id, 'upsert', e.clientTxId, e);
      }
      if (newExpenses.length > 0) {
        await database.expenses.bulkAdd(newExpenses);
        for (const exp of newExpenses) {
          await queueLabourOutbox(database, 'expense', exp.id, 'upsert', exp.clientTxId, exp);
        }
      }
    }
  );
}

/**
 * Updates an individual worker's attendance entry and synchronizes its linked Labour expense.
 */
export async function updateIndividualAttendance(
  entryId: string,
  input: IndividualAttendanceInput,
  database: ManaPolamDB = db
): Promise<LabourAttendanceEntry> {
  const parsed = individualAttendanceInputSchema.parse(input);
  const existing = await database.labourAttendance.get(entryId);
  if (!existing || existing.archivedAt) throw new Error('errors.notFound');

  const crop = await database.crops.get(parsed.cropId);
  if (!crop) throw new Error('validation.cropRequired');
  const worker = await database.workers.get(parsed.workerId);
  if (!worker) throw new Error('validation.workerRequired');

  const now = new Date().toISOString();
  const normalized = normalizeActivityText(parsed.activityDescription);
  const wage = round2(parsed.wagePerWorker);

  const updated: LabourAttendanceEntry = {
    ...existing,
    attendanceDate: parsed.attendanceDate,
    fieldId: crop.fieldId,
    seasonId: crop.seasonId,
    cropId: crop.id,
    activityDescription: parsed.activityDescription.trim(),
    activityNormalized: normalized,
    workerId: worker.id,
    workerNameSnapshot: worker.name,
    workerType: worker.workerType,
    wagePerWorker: wage,
    totalWageAmount: wage,
    remarks: parsed.remarks || undefined,
    updatedAt: now,
  };

  await database.transaction(
    'rw',
    [database.labourAttendance, database.expenses, database.syncOutbox],
    async () => {
      await database.labourAttendance.put(updated);
      await queueLabourOutbox(
        database,
        'labour_attendance',
        updated.id,
        'upsert',
        generateId(),
        updated
      );

      const linkedExp = await database.expenses
        .filter((e) => !e.archivedAt && e.sourceAttendanceId === updated.id)
        .first();
      if (linkedExp) {
        if (wage > 0) {
          const updatedExp: Expense = {
            ...linkedExp,
            cropId: updated.cropId,
            fieldId: updated.fieldId,
            seasonId: updated.seasonId,
            expenseDate: updated.attendanceDate,
            activityDescription: updated.activityDescription,
            activityNormalized: updated.activityNormalized,
            amountInr: wage,
            vendorOrPerson: worker.name,
            notes: updated.remarks,
            updatedAt: now,
          };
          await database.expenses.put(updatedExp);
          await queueLabourOutbox(
            database,
            'expense',
            updatedExp.id,
            'upsert',
            generateId(),
            updatedExp
          );
        } else {
          const archivedExp = { ...linkedExp, archivedAt: now, updatedAt: now };
          await database.expenses.put(archivedExp);
        }
      } else if (wage > 0) {
        const cnt = await database.expenses.count();
        const expCode = `LAB-${parsed.attendanceDate.replace(/-/g, '')}-${String(cnt + 1).padStart(3, '0')}`;
        const createdExp = buildAttendanceExpense(updated, generateId(), expCode, now, 'credit');
        await database.expenses.add(createdExp);
        await queueLabourOutbox(
          database,
          'expense',
          createdExp.id,
          'upsert',
          createdExp.clientTxId,
          createdExp
        );
      }
    }
  );

  return updated;
}

/**
 * Archives an attendance entry (or whole batch session), its auto-posted Labour expense(s),
 * and any wage payments directly attached to that session.
 */
export async function archiveAttendanceSession(
  sessionKey: string,
  isBatch: boolean,
  database: ManaPolamDB = db
): Promise<void> {
  const now = new Date().toISOString();
  const entries = (
    isBatch
      ? await database.labourAttendance.where('batchGroupId').equals(sessionKey).toArray()
      : await database.labourAttendance.where('id').equals(sessionKey).toArray()
  ).filter((e) => !e.archivedAt);

  if (entries.length === 0) return;
  const entryIds = new Set(entries.map((e) => e.id));

  await database.transaction(
    'rw',
    [database.labourAttendance, database.expenses, database.wagePayments, database.syncOutbox],
    async () => {
      for (const entry of entries) {
        const archived: LabourAttendanceEntry = { ...entry, archivedAt: now, updatedAt: now };
        await database.labourAttendance.put(archived);
        await queueLabourOutbox(
          database,
          'labour_attendance',
          archived.id,
          'archive',
          generateId(),
          archived
        );
      }

      const linkedExpenses = await database.expenses
        .filter(
          (exp) =>
            !exp.archivedAt &&
            Boolean(exp.sourceAttendanceId && entryIds.has(exp.sourceAttendanceId))
        )
        .toArray();
      for (const exp of linkedExpenses) {
        const archivedExp: Expense = { ...exp, archivedAt: now, updatedAt: now };
        await database.expenses.put(archivedExp);
        await queueLabourOutbox(
          database,
          'expense',
          archivedExp.id,
          'archive',
          generateId(),
          archivedExp
        );
      }

      const linkedPayments = await database.wagePayments
        .filter(
          (p) =>
            !p.archivedAt &&
            Boolean(
              (isBatch && p.batchGroupId === sessionKey) ||
                (p.attendanceEntryId && entryIds.has(p.attendanceEntryId))
            )
        )
        .toArray();
      for (const p of linkedPayments) {
        const archivedPay: WagePayment = { ...p, archivedAt: now, updatedAt: now };
        await database.wagePayments.put(archivedPay);
        await queueLabourOutbox(
          database,
          'wage_payment',
          archivedPay.id,
          'archive',
          generateId(),
          archivedPay
        );
      }
    }
  );
}

// ---------------- WAGE PAYMENTS & ADVANCES (NEVER COUNTED AS EXTRA EXPENSES) ----------------

export async function recordWagePayment(
  input: WagePaymentInput,
  database: ManaPolamDB = db
): Promise<WagePayment> {
  const parsed = wagePaymentInputSchema.parse(input);
  const now = new Date().toISOString();

  const payment: WagePayment = {
    id: generateId(),
    paymentDate: parsed.paymentDate,
    paymentKind: parsed.paymentKind,
    workerId: parsed.workerId || undefined,
    attendanceEntryId: parsed.attendanceEntryId || undefined,
    batchGroupId: parsed.batchGroupId || undefined,
    amountPaid: round2(parsed.amountPaid),
    paymentMethod: parsed.paymentMethod,
    notes: parsed.notes || undefined,
    clientTxId: generateId(),
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await database.transaction('rw', [database.wagePayments, database.syncOutbox], async () => {
    await database.wagePayments.add(payment);
    await queueLabourOutbox(
      database,
      'wage_payment',
      payment.id,
      'upsert',
      payment.clientTxId,
      payment
    );
  });

  return payment;
}

export async function updateWagePayment(
  id: string,
  input: WagePaymentInput,
  database: ManaPolamDB = db
): Promise<WagePayment> {
  const parsed = wagePaymentInputSchema.parse(input);
  const existing = await database.wagePayments.get(id);
  if (!existing || existing.archivedAt) throw new Error('errors.notFound');

  const updated: WagePayment = {
    ...existing,
    paymentDate: parsed.paymentDate,
    paymentKind: parsed.paymentKind,
    amountPaid: round2(parsed.amountPaid),
    paymentMethod: parsed.paymentMethod,
    notes: parsed.notes || undefined,
    updatedAt: new Date().toISOString(),
  };

  await database.transaction('rw', [database.wagePayments, database.syncOutbox], async () => {
    await database.wagePayments.put(updated);
    await queueLabourOutbox(
      database,
      'wage_payment',
      updated.id,
      'upsert',
      generateId(),
      updated
    );
  });

  return updated;
}

export async function archiveWagePayment(
  id: string,
  database: ManaPolamDB = db
): Promise<void> {
  const existing = await database.wagePayments.get(id);
  if (!existing) return;
  const archived: WagePayment = {
    ...existing,
    archivedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await database.transaction('rw', [database.wagePayments, database.syncOutbox], async () => {
    await database.wagePayments.put(archived);
    await queueLabourOutbox(
      database,
      'wage_payment',
      archived.id,
      'archive',
      generateId(),
      archived
    );
  });
}
