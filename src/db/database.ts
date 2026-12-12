import Dexie, { type Table } from 'dexie';
import type {
  ActivityCatalogItem,
  AppSettings,
  Crop,
  Expense,
  ExpenseCategory,
  Field,
  HarvestRecord,
  LabourAttendanceEntry,
  SaleRecord,
  Season,
  SeasonTemplate,
  SyncOutboxItem,
  WagePayment,
  Worker,
} from '../domain/types';

export class ManaPolamDB extends Dexie {
  fields!: Table<Field, string>;
  seasonTemplates!: Table<SeasonTemplate, string>;
  seasons!: Table<Season, string>;
  crops!: Table<Crop, string>;
  expenseCategories!: Table<ExpenseCategory, string>;
  activityCatalog!: Table<ActivityCatalogItem, string>;
  expenses!: Table<Expense, string>;
  workers!: Table<Worker, string>;
  labourAttendance!: Table<LabourAttendanceEntry, string>;
  wagePayments!: Table<WagePayment, string>;
  harvestRecords!: Table<HarvestRecord, string>;
  salesRecords!: Table<SaleRecord, string>;
  syncOutbox!: Table<SyncOutboxItem, string>;
  settings!: Table<AppSettings, string>;

  constructor(name = 'mana_polam_db') {
    super(name);
    this.version(1).stores({
      fields: 'id, fieldCode, name, archivedAt',
      seasonTemplates: 'id, code, sortOrder',
      seasons: 'id, fieldId, templateCode, calendarYear, status, archivedAt',
      crops: 'id, fieldId, seasonId, status, archivedAt',
      expenseCategories: 'code, sortOrder',
      activityCatalog: 'id, categoryCode, canonicalKey',
      expenses:
        'id, expenseCode, cropId, fieldId, seasonId, expenseDate, categoryCode, activityNormalized, clientTxId, archivedAt',
      syncOutbox: 'id, entityType, entityId, status, createdAt',
      settings: 'id',
    });

    this.version(2).stores({
      fields: 'id, fieldCode, name, archivedAt',
      seasonTemplates: 'id, code, sortOrder',
      seasons: 'id, fieldId, templateCode, calendarYear, status, archivedAt',
      crops: 'id, fieldId, seasonId, status, archivedAt',
      expenseCategories: 'code, sortOrder',
      activityCatalog: 'id, categoryCode, canonicalKey',
      expenses:
        'id, expenseCode, cropId, fieldId, seasonId, expenseDate, categoryCode, activityNormalized, sourceAttendanceId, clientTxId, archivedAt',
      workers: 'id, name, workerType, archivedAt',
      labourAttendance:
        'id, attendanceDate, fieldId, seasonId, cropId, workerId, batchGroupId, entryMode, clientTxId, archivedAt',
      wagePayments:
        'id, paymentDate, paymentKind, workerId, attendanceEntryId, batchGroupId, clientTxId, archivedAt',
      syncOutbox: 'id, entityType, entityId, status, createdAt',
      settings: 'id',
    });

    this.version(3).stores({
      fields: 'id, fieldCode, name, archivedAt',
      seasonTemplates: 'id, code, sortOrder',
      seasons: 'id, fieldId, templateCode, calendarYear, status, archivedAt',
      crops: 'id, fieldId, seasonId, status, archivedAt',
      expenseCategories: 'code, sortOrder',
      activityCatalog: 'id, categoryCode, canonicalKey',
      expenses:
        'id, expenseCode, cropId, fieldId, seasonId, expenseDate, categoryCode, activityNormalized, sourceAttendanceId, clientTxId, archivedAt',
      workers: 'id, name, workerType, archivedAt',
      labourAttendance:
        'id, attendanceDate, fieldId, seasonId, cropId, workerId, batchGroupId, entryMode, clientTxId, archivedAt',
      wagePayments:
        'id, paymentDate, paymentKind, workerId, attendanceEntryId, batchGroupId, clientTxId, archivedAt',
      harvestRecords: 'id, cropId, fieldId, seasonId, harvestDate, clientTxId, archivedAt',
      salesRecords: 'id, cropId, fieldId, seasonId, harvestId, saleDate, clientTxId, archivedAt',
      syncOutbox: 'id, entityType, entityId, status, createdAt',
      settings: 'id',
    });
  }
}

export const db = new ManaPolamDB();
