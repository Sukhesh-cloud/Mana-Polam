import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { ManaPolamDB } from './database';
import {
  archiveField,
  createCrop,
  createExpense,
  createField,
  createSeason,
  exportBackupJSON,
  initializeDatabase,
  restoreBackupJSON,
  updateCrop,
} from './repository';

let testDb: ManaPolamDB;

beforeEach(async () => {
  testDb = new ManaPolamDB(`test_mana_polam_${Math.random().toString(36).slice(2)}`);
  await initializeDatabase(testDb);
});

describe('Mana Polam Repository & Business Workflows', () => {
  it('seeds default catalogs and sample paddy farm on initial load', async () => {
    expect(await testDb.expenseCategories.count()).toBe(10);
    expect(await testDb.seasonTemplates.count()).toBe(3);
    expect(await testDb.fields.count()).toBe(3);
    expect(await testDb.seasons.count()).toBe(4);
    expect(await testDb.crops.count()).toBe(4);
    expect(await testDb.expenses.count()).toBe(20);
    expect(await testDb.workers.count()).toBe(3);
  });

  it('executes full Land -> Season -> Crop -> Expense workflow and enforces hierarchy alignment', async () => {
    const field = await createField(
      {
        fieldCode: 'FLD-099',
        name: 'West Canal Plot',
        village: 'Tenali',
        totalAcreage: 5.5,
        surveyNumber: '220/1',
        notes: '',
      },
      testDb
    );

    const season = await createSeason(
      {
        fieldId: field.id,
        templateCode: 'tolakari',
        seasonName: 'Tolakari 2026',
        calendarYear: 2026,
        yearLabel: '2026',
        startDate: '2026-06-10',
        endDate: '2026-10-30',
        status: 'active',
        notes: '',
      },
      testDb
    );

    const crop = await createCrop(
      {
        fieldId: field.id,
        seasonId: season.id,
        cropName: 'Paddy',
        cropVariety: 'BPT 5204',
        cultivatedAcreage: 5.5,
        cultivationStartDate: '2026-06-15',
        sowingDate: '2026-07-05',
        expectedHarvestDate: '2026-10-25',
        actualHarvestDate: '',
        status: 'in_progress',
        remarks: '',
      },
      testDb
    );

    const expense = await createExpense(
      {
        cropId: crop.id,
        expenseDate: '2026-07-05',
        categoryCode: 'labour',
        activityDescription: '  Bund Repair  ',
        amountInr: 2500,
        quantity: 5,
        unit: 'workers',
        vendorOrPerson: 'Subba Rao',
        paymentMethod: 'cash',
        notes: '',
      },
      testDb
    );

    expect(expense.fieldId).toBe(field.id);
    expect(expense.seasonId).toBe(season.id);
    expect(expense.activityNormalized).toBe('bund repair');
    expect(expense.clientTxId).toBeTruthy();

    // Sync outbox should contain pending entries for offline sync
    const pendingCount = await testDb.syncOutbox.where('status').equals('pending').count();
    expect(pendingCount).toBeGreaterThanOrEqual(4);
  });

  it('rejects duplicate active field codes', async () => {
    await expect(
      createField(
        {
          fieldCode: 'FLD-001', // Already exists in sample data
          name: 'Duplicate',
          village: 'Pedakakani',
          totalAcreage: 2,
        },
        testDb
      )
    ).rejects.toThrow('validation.duplicateFieldCode');
  });

  it('preserves historical financial records when a field is archived', async () => {
    const beforeExpCount = await testDb.expenses.count();
    await archiveField('fld-east', testDb);

    const archivedField = await testDb.fields.get('fld-east');
    expect(archivedField?.archivedAt).toBeTruthy();
    expect(await testDb.expenses.count()).toBe(beforeExpCount);
  });

  it('exports and restores a complete JSON backup cleanly', async () => {
    const snapshot = await exportBackupJSON(testDb);
    expect(snapshot.app).toBe('Mana Polam');
    expect(snapshot.expenses.length).toBe(20);

    await testDb.expenses.clear();
    expect(await testDb.expenses.count()).toBe(0);

    await restoreBackupJSON(snapshot, testDb);
    expect(await testDb.expenses.count()).toBe(20);
  });

  it('edits crop name and crop variety cleanly', async () => {
    const updated = await updateCrop(
      'crp-east-dal-2026',
      {
        fieldId: 'fld-east',
        seasonId: 'sea-east-dal-2026',
        cropName: 'Paddy (Rabi)',
        cropVariety: 'BPT-5204 / Grade-A',
        cultivatedAcreage: 4.5,
        cultivationStartDate: '2026-11-20',
        sowingDate: '2026-12-08',
        expectedHarvestDate: '2027-04-10',
        actualHarvestDate: '',
        status: 'in_progress',
        remarks: '',
      },
      testDb
    );
    expect(updated.cropName).toBe('Paddy (Rabi)');
    expect(updated.cropVariety).toBe('BPT-5204 / Grade-A');
  });
});
