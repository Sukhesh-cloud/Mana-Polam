import {
  DEFAULT_ACTIVITY_CATALOG,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_SEASON_TEMPLATES,
} from './catalogDefaults';
import { db, type ManaPolamDB } from './database';
import { buildSampleDataset } from './sampleDataset';
import { generateId, normalizeActivityText } from '../domain/formatters';
import type {
  AppSettings,
  Crop,
  Expense,
  Field,
  HarvestRecord,
  LabourAttendanceEntry,
  LanguageCode,
  SaleRecord,
  Season,
  SeasonTemplate,
  SyncOutboxItem,
  ThemeMode,
  WagePayment,
  Worker,
} from '../domain/types';
import {
  cropInputSchema,
  expenseInputSchema,
  fieldInputSchema,
  seasonInputSchema,
  type CropInput,
  type ExpenseInput,
  type FieldInput,
  type SeasonInput,
} from '../domain/validation';

let initPromise: Promise<void> | null = null;

export async function initializeDatabase(database: ManaPolamDB = db): Promise<void> {
  if (database === db && initPromise) {
    return initPromise;
  }

  const run = async () => {
    const catCount = await database.expenseCategories.count();
    if (catCount === 0) {
      await database.expenseCategories.bulkPut(DEFAULT_EXPENSE_CATEGORIES);
    }

    const tplCount = await database.seasonTemplates.count();
    if (tplCount === 0) {
      await database.seasonTemplates.bulkPut(DEFAULT_SEASON_TEMPLATES);
    }

    const actCount = await database.activityCatalog.count();
    if (actCount === 0) {
      await database.activityCatalog.bulkPut(DEFAULT_ACTIVITY_CATALOG);
    } else {
      // Ensure newly added predefined catalog items (e.g. Drying Paddy, Seedbed) are present
      await database.activityCatalog.bulkPut(DEFAULT_ACTIVITY_CATALOG);
    }

    const existingSettings = await database.settings.get('app_settings');
    if (!existingSettings) {
      const sample = buildSampleDataset();
      const fieldCount = await database.fields.count();
      if (fieldCount === 0) {
        await database.transaction(
          'rw',
          [
            database.fields,
            database.seasons,
            database.crops,
            database.expenses,
            database.workers,
            database.labourAttendance,
            database.wagePayments,
            database.harvestRecords,
            database.salesRecords,
            database.settings,
          ],
          async () => {
            await database.fields.bulkPut(sample.fields);
            await database.seasons.bulkPut(sample.seasons);
            await database.crops.bulkPut(sample.crops);
            await database.expenses.bulkPut(sample.expenses);
            await database.workers.bulkPut(sample.workers);
            await database.labourAttendance.bulkPut(sample.labourAttendance);
            await database.wagePayments.bulkPut(sample.wagePayments);
            await database.harvestRecords.bulkPut(sample.harvestRecords);
            await database.salesRecords.bulkPut(sample.salesRecords);
            await database.settings.put({
              id: 'app_settings',
              farmName: 'Mana Polam',
              farmerName: 'Farmer',
              language: 'en',
              theme: 'light',
              lastSyncedAt: null,
              lastUsedCropId: sample.crops[1]?.id ?? null,
              seededSampleData: true,
            });
          }
        );
      } else {
        await database.settings.put({
          id: 'app_settings',
          farmName: 'Mana Polam',
          farmerName: 'Farmer',
          language: 'en',
          theme: 'light',
          lastSyncedAt: null,
          lastUsedCropId: null,
          seededSampleData: false,
        });
      }
    } else if (existingSettings.seededSampleData) {
      const workerCount = await database.workers.count();
      const attCount = await database.labourAttendance.count();
      if (workerCount === 0 && attCount === 0) {
        const sample = buildSampleDataset();
        await database.workers.bulkPut(sample.workers);
      }
    }
  };

  if (database === db) {
    initPromise = run().catch((err) => {
      initPromise = null;
      throw err;
    });
    return initPromise;
  }

  return run();
}

async function queueOutbox(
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

// ---------------- FIELDS ----------------

export async function createField(
  input: FieldInput,
  database: ManaPolamDB = db
): Promise<Field> {
  const parsed = fieldInputSchema.parse(input);
  const existingCode = await database.fields
    .where('fieldCode')
    .equalsIgnoreCase(parsed.fieldCode)
    .first();
  if (existingCode && !existingCode.archivedAt) {
    throw new Error('validation.duplicateFieldCode');
  }

  const now = new Date().toISOString();
  const field: Field = {
    id: generateId(),
    fieldCode: parsed.fieldCode.toUpperCase(),
    name: parsed.name,
    village: parsed.village,
    totalAcreage: parsed.totalAcreage,
    surveyNumber: parsed.surveyNumber || undefined,
    latitude: parsed.latitude,
    longitude: parsed.longitude,
    notes: parsed.notes || undefined,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await database.transaction('rw', database.fields, database.syncOutbox, async () => {
    await database.fields.add(field);
    await queueOutbox(database, 'field', field.id, 'upsert', generateId(), field);
  });

  return field;
}

export async function updateField(
  id: string,
  input: FieldInput,
  database: ManaPolamDB = db
): Promise<Field> {
  const parsed = fieldInputSchema.parse(input);
  const existing = await database.fields.get(id);
  if (!existing) throw new Error('errors.notFound');

  const duplicate = await database.fields
    .where('fieldCode')
    .equalsIgnoreCase(parsed.fieldCode)
    .first();
  if (duplicate && duplicate.id !== id && !duplicate.archivedAt) {
    throw new Error('validation.duplicateFieldCode');
  }

  const updated: Field = {
    ...existing,
    fieldCode: parsed.fieldCode.toUpperCase(),
    name: parsed.name,
    village: parsed.village,
    totalAcreage: parsed.totalAcreage,
    surveyNumber: parsed.surveyNumber || undefined,
    latitude: parsed.latitude,
    longitude: parsed.longitude,
    notes: parsed.notes || undefined,
    updatedAt: new Date().toISOString(),
  };

  await database.transaction('rw', database.fields, database.syncOutbox, async () => {
    await database.fields.put(updated);
    await queueOutbox(database, 'field', updated.id, 'upsert', generateId(), updated);
  });

  return updated;
}

export async function archiveField(id: string, database: ManaPolamDB = db): Promise<void> {
  const existing = await database.fields.get(id);
  if (!existing) return;
  const archived: Field = {
    ...existing,
    archivedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await database.transaction('rw', database.fields, database.syncOutbox, async () => {
    await database.fields.put(archived);
    await queueOutbox(database, 'field', archived.id, 'archive', generateId(), archived);
  });
}

// ---------------- SEASONS ----------------

export async function createSeason(
  input: SeasonInput,
  database: ManaPolamDB = db
): Promise<Season> {
  const parsed = seasonInputSchema.parse(input);
  const field = await database.fields.get(parsed.fieldId);
  if (!field) throw new Error('validation.fieldRequired');

  const now = new Date().toISOString();
  const season: Season = {
    id: generateId(),
    fieldId: parsed.fieldId,
    templateCode: parsed.templateCode,
    seasonName: parsed.seasonName,
    calendarYear: parsed.calendarYear,
    yearLabel: parsed.yearLabel,
    startDate: parsed.startDate,
    endDate: parsed.endDate,
    status: parsed.status,
    notes: parsed.notes || undefined,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await database.transaction('rw', database.seasons, database.syncOutbox, async () => {
    await database.seasons.add(season);
    await queueOutbox(database, 'season', season.id, 'upsert', generateId(), season);
  });

  return season;
}

export async function updateSeason(
  id: string,
  input: SeasonInput,
  database: ManaPolamDB = db
): Promise<Season> {
  const parsed = seasonInputSchema.parse(input);
  const existing = await database.seasons.get(id);
  if (!existing) throw new Error('errors.notFound');

  const updated: Season = {
    ...existing,
    fieldId: parsed.fieldId,
    templateCode: parsed.templateCode,
    seasonName: parsed.seasonName,
    calendarYear: parsed.calendarYear,
    yearLabel: parsed.yearLabel,
    startDate: parsed.startDate,
    endDate: parsed.endDate,
    status: parsed.status,
    notes: parsed.notes || undefined,
    updatedAt: new Date().toISOString(),
  };

  await database.transaction('rw', database.seasons, database.syncOutbox, async () => {
    await database.seasons.put(updated);
    await queueOutbox(database, 'season', updated.id, 'upsert', generateId(), updated);
  });

  return updated;
}

export async function updateSeasonTemplateDates(
  template: SeasonTemplate,
  database: ManaPolamDB = db
): Promise<void> {
  await database.seasonTemplates.put(template);
}

// ---------------- CROPS ----------------

export async function createCrop(
  input: CropInput,
  database: ManaPolamDB = db
): Promise<Crop> {
  const parsed = cropInputSchema.parse(input);
  const season = await database.seasons.get(parsed.seasonId);
  if (!season) throw new Error('validation.seasonRequired');

  const now = new Date().toISOString();
  const crop: Crop = {
    id: generateId(),
    fieldId: season.fieldId, // Guarantee hierarchy alignment
    seasonId: season.id,
    cropName: parsed.cropName,
    cropVariety: parsed.cropVariety || undefined,
    cultivatedAcreage: parsed.cultivatedAcreage,
    cultivationStartDate: parsed.cultivationStartDate,
    sowingDate: parsed.sowingDate || undefined,
    expectedHarvestDate: parsed.expectedHarvestDate || undefined,
    actualHarvestDate: parsed.actualHarvestDate || undefined,
    status: parsed.status,
    remarks: parsed.remarks || undefined,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await database.transaction('rw', database.crops, database.syncOutbox, async () => {
    await database.crops.add(crop);
    await queueOutbox(database, 'crop', crop.id, 'upsert', generateId(), crop);
  });

  return crop;
}

export async function updateCrop(
  id: string,
  input: CropInput,
  database: ManaPolamDB = db
): Promise<Crop> {
  const parsed = cropInputSchema.parse(input);
  const existing = await database.crops.get(id);
  if (!existing) throw new Error('errors.notFound');

  const season = await database.seasons.get(parsed.seasonId);
  if (!season) throw new Error('validation.seasonRequired');

  const updated: Crop = {
    ...existing,
    fieldId: season.fieldId,
    seasonId: season.id,
    cropName: parsed.cropName,
    cropVariety: parsed.cropVariety || undefined,
    cultivatedAcreage: parsed.cultivatedAcreage,
    cultivationStartDate: parsed.cultivationStartDate,
    sowingDate: parsed.sowingDate || undefined,
    expectedHarvestDate: parsed.expectedHarvestDate || undefined,
    actualHarvestDate: parsed.actualHarvestDate || undefined,
    status: parsed.status,
    remarks: parsed.remarks || undefined,
    updatedAt: new Date().toISOString(),
  };

  await database.transaction('rw', database.crops, database.syncOutbox, async () => {
    await database.crops.put(updated);
    await queueOutbox(database, 'crop', updated.id, 'upsert', generateId(), updated);
  });

  return updated;
}

// ---------------- EXPENSES ----------------

export async function createExpense(
  input: ExpenseInput,
  database: ManaPolamDB = db
): Promise<Expense> {
  const parsed = expenseInputSchema.parse(input);
  const crop = await database.crops.get(parsed.cropId);
  if (!crop) throw new Error('validation.cropRequired');

  const now = new Date().toISOString();
  const normalized = normalizeActivityText(parsed.activityDescription);
  const existingCount = await database.expenses.count();
  const seq = String(existingCount + 1).padStart(3, '0');
  const year = parsed.expenseDate.slice(0, 4);
  const clientTxId = generateId();

  const expense: Expense = {
    id: generateId(),
    expenseCode: `EXP-${year}-${seq}`,
    cropId: crop.id,
    fieldId: crop.fieldId,
    seasonId: crop.seasonId,
    expenseDate: parsed.expenseDate,
    categoryCode: parsed.categoryCode,
    activityDescription: parsed.activityDescription.trim(),
    activityNormalized: normalized,
    amountInr: Math.round((parsed.amountInr + Number.EPSILON) * 100) / 100,
    quantity: parsed.quantity,
    unit: parsed.unit || undefined,
    vendorOrPerson: parsed.vendorOrPerson || undefined,
    paymentMethod: parsed.paymentMethod,
    notes: parsed.notes || undefined,
    sourceType: 'manual',
    clientTxId,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await database.transaction(
    'rw',
    database.expenses,
    database.activityCatalog,
    database.settings,
    database.syncOutbox,
    async () => {
      await database.expenses.add(expense);

      // Remember custom activity descriptions for easy future tapping
      const existingAct = await database.activityCatalog
        .where('categoryCode')
        .equals(expense.categoryCode)
        .filter((a) => a.canonicalKey === normalized)
        .first();
      if (!existingAct) {
        await database.activityCatalog.add({
          id: generateId(),
          categoryCode: expense.categoryCode,
          canonicalKey: normalized,
          displayName: expense.activityDescription,
          isPredefined: false,
        });
      }

      const settings = await database.settings.get('app_settings');
      if (settings) {
        await database.settings.put({ ...settings, lastUsedCropId: crop.id });
      }

      await queueOutbox(database, 'expense', expense.id, 'upsert', clientTxId, expense);
    }
  );

  return expense;
}

export async function updateExpense(
  id: string,
  input: ExpenseInput,
  database: ManaPolamDB = db
): Promise<Expense> {
  const parsed = expenseInputSchema.parse(input);
  const existing = await database.expenses.get(id);
  if (!existing) throw new Error('errors.notFound');

  const crop = await database.crops.get(parsed.cropId);
  if (!crop) throw new Error('validation.cropRequired');

  const normalized = normalizeActivityText(parsed.activityDescription);
  const updated: Expense = {
    ...existing,
    cropId: crop.id,
    fieldId: crop.fieldId,
    seasonId: crop.seasonId,
    expenseDate: parsed.expenseDate,
    categoryCode: parsed.categoryCode,
    activityDescription: parsed.activityDescription.trim(),
    activityNormalized: normalized,
    amountInr: Math.round((parsed.amountInr + Number.EPSILON) * 100) / 100,
    quantity: parsed.quantity,
    unit: parsed.unit || undefined,
    vendorOrPerson: parsed.vendorOrPerson || undefined,
    paymentMethod: parsed.paymentMethod,
    notes: parsed.notes || undefined,
    updatedAt: new Date().toISOString(),
  };

  await database.transaction('rw', database.expenses, database.syncOutbox, async () => {
    await database.expenses.put(updated);
    await queueOutbox(database, 'expense', updated.id, 'upsert', generateId(), updated);
  });

  return updated;
}

export async function archiveExpense(id: string, database: ManaPolamDB = db): Promise<void> {
  const existing = await database.expenses.get(id);
  if (!existing) return;
  const now = new Date().toISOString();
  const archived: Expense = {
    ...existing,
    archivedAt: now,
    updatedAt: now,
  };
  await database.transaction(
    'rw',
    [database.expenses, database.labourAttendance, database.wagePayments, database.syncOutbox],
    async () => {
      await database.expenses.put(archived);
      await queueOutbox(database, 'expense', archived.id, 'archive', generateId(), archived);

      // Keep linked Labour attendance & direct session payments synchronized
      if (existing.sourceType === 'labour_attendance' && existing.sourceAttendanceId) {
        const linkedAtt = await database.labourAttendance.get(existing.sourceAttendanceId);
        if (linkedAtt && !linkedAtt.archivedAt) {
          const archivedAtt = { ...linkedAtt, archivedAt: now, updatedAt: now };
          await database.labourAttendance.put(archivedAtt);
          await queueOutbox(
            database,
            'labour_attendance',
            archivedAtt.id,
            'archive',
            generateId(),
            archivedAtt
          );
        }
        const linkedPays = await database.wagePayments
          .filter(
            (p) =>
              !p.archivedAt &&
              p.attendanceEntryId === existing.sourceAttendanceId
          )
          .toArray();
        for (const p of linkedPays) {
          const archivedPay = { ...p, archivedAt: now, updatedAt: now };
          await database.wagePayments.put(archivedPay);
          await queueOutbox(
            database,
            'wage_payment',
            archivedPay.id,
            'archive',
            generateId(),
            archivedPay
          );
        }
      }
    }
  );
}

// ---------------- SETTINGS, BACKUP & RESTORE ----------------

export async function updateAppSettings(
  patch: Partial<Omit<AppSettings, 'id'>>,
  database: ManaPolamDB = db
): Promise<AppSettings> {
  const current = (await database.settings.get('app_settings')) ?? {
    id: 'app_settings' as const,
    farmName: 'Mana Polam',
    farmerName: 'Farmer',
    language: 'en' as LanguageCode,
    theme: 'light' as ThemeMode,
    lastSyncedAt: null,
    lastUsedCropId: null,
    seededSampleData: false,
  };
  const next: AppSettings = { ...current, ...patch, id: 'app_settings' };
  await database.settings.put(next);
  return next;
}

export interface BackupSnapshot {
  app: 'Mana Polam';
  version: 1 | 2 | 3;
  exportedAt: string;
  fields: Field[];
  seasonTemplates: SeasonTemplate[];
  seasons: Season[];
  crops: Crop[];
  expenses: Expense[];
  workers?: Worker[];
  labourAttendance?: LabourAttendanceEntry[];
  wagePayments?: WagePayment[];
  harvestRecords?: HarvestRecord[];
  salesRecords?: SaleRecord[];
  settings?: AppSettings;
}

export async function exportBackupJSON(database: ManaPolamDB = db): Promise<BackupSnapshot> {
  const [
    fields,
    seasonTemplates,
    seasons,
    crops,
    expenses,
    workers,
    labourAttendance,
    wagePayments,
    harvestRecords,
    salesRecords,
    settings,
  ] = await Promise.all([
    database.fields.toArray(),
    database.seasonTemplates.toArray(),
    database.seasons.toArray(),
    database.crops.toArray(),
    database.expenses.toArray(),
    database.workers.toArray(),
    database.labourAttendance.toArray(),
    database.wagePayments.toArray(),
    database.harvestRecords.toArray(),
    database.salesRecords.toArray(),
    database.settings.get('app_settings'),
  ]);

  return {
    app: 'Mana Polam',
    version: 3,
    exportedAt: new Date().toISOString(),
    fields,
    seasonTemplates,
    seasons,
    crops,
    expenses,
    workers,
    labourAttendance,
    wagePayments,
    harvestRecords,
    salesRecords,
    settings,
  };
}

export async function restoreBackupJSON(
  snapshot: BackupSnapshot,
  database: ManaPolamDB = db
): Promise<void> {
  if (snapshot.app !== 'Mana Polam' || !Array.isArray(snapshot.fields) || !Array.isArray(snapshot.expenses)) {
    throw new Error('errors.invalidBackupFile');
  }

  await database.transaction(
    'rw',
    [
      database.fields,
      database.seasonTemplates,
      database.seasons,
      database.crops,
      database.expenses,
      database.workers,
      database.labourAttendance,
      database.wagePayments,
      database.harvestRecords,
      database.salesRecords,
      database.syncOutbox,
    ],
    async () => {
      await database.fields.clear();
      await database.seasons.clear();
      await database.crops.clear();
      await database.expenses.clear();
      await database.workers.clear();
      await database.labourAttendance.clear();
      await database.wagePayments.clear();
      await database.harvestRecords.clear();
      await database.salesRecords.clear();
      await database.syncOutbox.clear();

      if (snapshot.seasonTemplates?.length) {
        await database.seasonTemplates.bulkPut(snapshot.seasonTemplates);
      }
      if (snapshot.fields.length) await database.fields.bulkPut(snapshot.fields);
      if (snapshot.seasons?.length) await database.seasons.bulkPut(snapshot.seasons);
      if (snapshot.crops?.length) await database.crops.bulkPut(snapshot.crops);
      if (snapshot.expenses.length) await database.expenses.bulkPut(snapshot.expenses);
      if (snapshot.workers?.length) await database.workers.bulkPut(snapshot.workers);
      if (snapshot.labourAttendance?.length) {
        await database.labourAttendance.bulkPut(snapshot.labourAttendance);
      }
      if (snapshot.wagePayments?.length) {
        await database.wagePayments.bulkPut(snapshot.wagePayments);
      }
      if (snapshot.harvestRecords?.length) {
        await database.harvestRecords.bulkPut(snapshot.harvestRecords);
      }
      if (snapshot.salesRecords?.length) {
        await database.salesRecords.bulkPut(snapshot.salesRecords);
      }
    }
  );
}

export async function resetToSampleData(database: ManaPolamDB = db): Promise<void> {
  const sample = buildSampleDataset();
  await database.transaction(
    'rw',
    [
      database.fields,
      database.seasons,
      database.crops,
      database.expenses,
      database.workers,
      database.labourAttendance,
      database.wagePayments,
      database.harvestRecords,
      database.salesRecords,
      database.syncOutbox,
      database.settings,
    ],
    async () => {
      await database.fields.clear();
      await database.seasons.clear();
      await database.crops.clear();
      await database.expenses.clear();
      await database.workers.clear();
      await database.labourAttendance.clear();
      await database.wagePayments.clear();
      await database.harvestRecords.clear();
      await database.salesRecords.clear();
      await database.syncOutbox.clear();

      await database.fields.bulkPut(sample.fields);
      await database.seasons.bulkPut(sample.seasons);
      await database.crops.bulkPut(sample.crops);
      await database.expenses.bulkPut(sample.expenses);
      await database.workers.bulkPut(sample.workers);
      await database.labourAttendance.bulkPut(sample.labourAttendance);
      await database.wagePayments.bulkPut(sample.wagePayments);
      await database.harvestRecords.bulkPut(sample.harvestRecords);
      await database.salesRecords.bulkPut(sample.salesRecords);
      const settings = await database.settings.get('app_settings');
      if (settings) {
        await database.settings.put({
          ...settings,
          lastUsedCropId: sample.crops[1]?.id ?? null,
          seededSampleData: true,
        });
      }
    }
  );
}

export async function clearAllUserData(database: ManaPolamDB = db): Promise<void> {
  await database.transaction(
    'rw',
    [
      database.fields,
      database.seasons,
      database.crops,
      database.expenses,
      database.workers,
      database.labourAttendance,
      database.wagePayments,
      database.harvestRecords,
      database.salesRecords,
      database.syncOutbox,
      database.settings,
    ],
    async () => {
      await database.fields.clear();
      await database.seasons.clear();
      await database.crops.clear();
      await database.expenses.clear();
      await database.workers.clear();
      await database.labourAttendance.clear();
      await database.wagePayments.clear();
      await database.harvestRecords.clear();
      await database.salesRecords.clear();
      await database.syncOutbox.clear();
      const settings = await database.settings.get('app_settings');
      if (settings) {
        await database.settings.put({
          ...settings,
          lastUsedCropId: null,
          seededSampleData: false,
        });
      }
    }
  );
}

export async function markOutboxSynced(database: ManaPolamDB = db): Promise<number> {
  const pending = await database.syncOutbox.where('status').equals('pending').toArray();
  const now = new Date().toISOString();
  await database.transaction('rw', database.syncOutbox, database.settings, async () => {
    for (const item of pending) {
      await database.syncOutbox.put({ ...item, status: 'synced' });
    }
    const settings = await database.settings.get('app_settings');
    if (settings) {
      await database.settings.put({ ...settings, lastSyncedAt: now });
    }
  });
  return pending.length;
}
