import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { computeCropPnL } from '../domain/pnlAggregations';
import { ManaPolamDB } from './database';
import {
  archiveHarvestRecord,
  createHarvestRecord,
  createSaleRecord,
  updateSaleRecord,
} from './harvestRepository';
import { exportBackupJSON, initializeDatabase, restoreBackupJSON } from './repository';

let testDb: ManaPolamDB;

beforeEach(async () => {
  testDb = new ManaPolamDB(`test_harvest_${Math.random().toString(36).slice(2)}`);
  await initializeDatabase(testDb);
});

describe('Stage 4: Harvest, Sales & Profit/Loss Calculations', () => {
  it('computes crop P&L accurately including harvesting & post-harvesting expenses', async () => {
    const crop = (await testDb.crops.get('crp-east-tol-2026'))!;
    const fields = await testDb.fields.toArray();
    const seasons = await testDb.seasons.toArray();
    const expenses = await testDb.expenses.toArray();
    const harvests = await testDb.harvestRecords.toArray();
    const sales = await testDb.salesRecords.toArray();

    const pnl = computeCropPnL(
      crop,
      new Map(fields.map((f) => [f.id, f])),
      new Map(seasons.map((s) => [s.id, s])),
      expenses,
      harvests,
      sales
    );

    // Seeded Tolakari 2026 East Field expenses = 3600 + 7200 + 11000 + 5400 + 6500 + 13500 = 47200
    // Seeded sale = 126 bags * 1750 = 220500 gross - 6300 transport = 214200 net revenue
    expect(pnl.cultivationExpenditure).toBe(47200);
    expect(pnl.harvestingAndPostExpenditure).toBe(13500);
    expect(pnl.grossRevenue).toBe(220500);
    expect(pnl.transportationCharges).toBe(6300);
    expect(pnl.netRevenue).toBe(214200);
    expect(pnl.netProfitLoss).toBe(167000);
    expect(pnl.profitLossPerAcre).toBeCloseTo(37111.11, 2);
  });

  it('creates, updates, archives harvest/sales and preserves them in JSON backup v3', async () => {
    const harv = await createHarvestRecord(
      {
        cropId: 'crp-east-dal-2026',
        harvestDate: '2027-04-10',
        quantity: 110,
        unit: 'bags',
        numberOfBags: 110,
        avgWeightPerBagKg: 75,
        notes: 'Good Dalava harvest',
      },
      testDb
    );

    const sale = await createSaleRecord(
      {
        cropId: 'crp-east-dal-2026',
        harvestId: harv.id,
        saleDate: '2027-04-12',
        quantitySold: 110,
        unit: 'bags',
        pricePerUnit: 1800,
        transportationCharges: 4000,
        buyerName: 'Guntur Mill',
        buyerPhone: '',
        notes: '',
      },
      testDb
    );

    expect(sale.grossRevenue).toBe(198000);
    expect(sale.netRevenue).toBe(194000);

    const updatedSale = await updateSaleRecord(
      sale.id,
      {
        cropId: 'crp-east-dal-2026',
        harvestId: harv.id,
        saleDate: '2027-04-12',
        quantitySold: 110,
        unit: 'bags',
        pricePerUnit: 1850,
        transportationCharges: 3500,
        buyerName: 'Guntur Mill',
      },
      testDb
    );
    expect(updatedSale.netRevenue).toBe(200000);

    const backup = await exportBackupJSON(testDb);
    expect(backup.version).toBe(3);
    expect(backup.harvestRecords?.length).toBe(2);
    expect(backup.salesRecords?.length).toBe(2);

    await testDb.harvestRecords.clear();
    await restoreBackupJSON(backup, testDb);
    expect(await testDb.harvestRecords.count()).toBe(2);

    await archiveHarvestRecord(harv.id, testDb);
    expect(await testDb.harvestRecords.filter((h) => !h.archivedAt).count()).toBe(1);
  });
});
