import { generateId } from '../domain/formatters';
import type { HarvestRecord, SaleRecord, SyncOutboxItem } from '../domain/types';
import {
  harvestInputSchema,
  saleInputSchema,
  type HarvestInput,
  type SaleInput,
} from '../domain/validation';
import { db, type ManaPolamDB } from './database';

function round2(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

async function queueHarvestOutbox(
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

// ---------------- HARVEST RECORDS ----------------

export async function createHarvestRecord(
  input: HarvestInput,
  database: ManaPolamDB = db
): Promise<HarvestRecord> {
  const parsed = harvestInputSchema.parse(input);
  const crop = await database.crops.get(parsed.cropId);
  if (!crop) throw new Error('validation.cropRequired');

  const now = new Date().toISOString();
  const record: HarvestRecord = {
    id: generateId(),
    cropId: crop.id,
    fieldId: crop.fieldId,
    seasonId: crop.seasonId,
    harvestDate: parsed.harvestDate,
    quantity: round2(parsed.quantity),
    unit: parsed.unit,
    numberOfBags: parsed.numberOfBags,
    avgWeightPerBagKg: parsed.avgWeightPerBagKg,
    notes: parsed.notes || undefined,
    clientTxId: generateId(),
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await database.transaction('rw', [database.harvestRecords, database.syncOutbox], async () => {
    await database.harvestRecords.add(record);
    await queueHarvestOutbox(
      database,
      'harvest_record',
      record.id,
      'upsert',
      record.clientTxId,
      record
    );
  });

  return record;
}

export async function updateHarvestRecord(
  id: string,
  input: HarvestInput,
  database: ManaPolamDB = db
): Promise<HarvestRecord> {
  const parsed = harvestInputSchema.parse(input);
  const existing = await database.harvestRecords.get(id);
  if (!existing || existing.archivedAt) throw new Error('errors.notFound');

  const crop = await database.crops.get(parsed.cropId);
  if (!crop) throw new Error('validation.cropRequired');

  const updated: HarvestRecord = {
    ...existing,
    cropId: crop.id,
    fieldId: crop.fieldId,
    seasonId: crop.seasonId,
    harvestDate: parsed.harvestDate,
    quantity: round2(parsed.quantity),
    unit: parsed.unit,
    numberOfBags: parsed.numberOfBags,
    avgWeightPerBagKg: parsed.avgWeightPerBagKg,
    notes: parsed.notes || undefined,
    updatedAt: new Date().toISOString(),
  };

  await database.transaction('rw', [database.harvestRecords, database.syncOutbox], async () => {
    await database.harvestRecords.put(updated);
    await queueHarvestOutbox(
      database,
      'harvest_record',
      updated.id,
      'upsert',
      generateId(),
      updated
    );
  });

  return updated;
}

export async function archiveHarvestRecord(
  id: string,
  database: ManaPolamDB = db
): Promise<void> {
  const existing = await database.harvestRecords.get(id);
  if (!existing) return;
  const archived: HarvestRecord = {
    ...existing,
    archivedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await database.transaction('rw', [database.harvestRecords, database.syncOutbox], async () => {
    await database.harvestRecords.put(archived);
    await queueHarvestOutbox(
      database,
      'harvest_record',
      archived.id,
      'archive',
      generateId(),
      archived
    );
  });
}

// ---------------- SALES RECORDS ----------------

export async function createSaleRecord(
  input: SaleInput,
  database: ManaPolamDB = db
): Promise<SaleRecord> {
  const parsed = saleInputSchema.parse(input);
  const crop = await database.crops.get(parsed.cropId);
  if (!crop) throw new Error('validation.cropRequired');

  const now = new Date().toISOString();
  const grossRevenue = round2(parsed.quantitySold * parsed.pricePerUnit);
  const transport = round2(parsed.transportationCharges ?? 0);
  const netRevenue = round2(grossRevenue - transport);

  const sale: SaleRecord = {
    id: generateId(),
    cropId: crop.id,
    fieldId: crop.fieldId,
    seasonId: crop.seasonId,
    harvestId: parsed.harvestId || undefined,
    saleDate: parsed.saleDate,
    quantitySold: round2(parsed.quantitySold),
    unit: parsed.unit,
    pricePerUnit: round2(parsed.pricePerUnit),
    grossRevenue,
    transportationCharges: transport,
    netRevenue,
    buyerName: parsed.buyerName || undefined,
    buyerPhone: parsed.buyerPhone || undefined,
    notes: parsed.notes || undefined,
    clientTxId: generateId(),
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await database.transaction('rw', [database.salesRecords, database.syncOutbox], async () => {
    await database.salesRecords.add(sale);
    await queueHarvestOutbox(database, 'sale_record', sale.id, 'upsert', sale.clientTxId, sale);
  });

  return sale;
}

export async function updateSaleRecord(
  id: string,
  input: SaleInput,
  database: ManaPolamDB = db
): Promise<SaleRecord> {
  const parsed = saleInputSchema.parse(input);
  const existing = await database.salesRecords.get(id);
  if (!existing || existing.archivedAt) throw new Error('errors.notFound');

  const crop = await database.crops.get(parsed.cropId);
  if (!crop) throw new Error('validation.cropRequired');

  const grossRevenue = round2(parsed.quantitySold * parsed.pricePerUnit);
  const transport = round2(parsed.transportationCharges ?? 0);
  const netRevenue = round2(grossRevenue - transport);

  const updated: SaleRecord = {
    ...existing,
    cropId: crop.id,
    fieldId: crop.fieldId,
    seasonId: crop.seasonId,
    harvestId: parsed.harvestId || undefined,
    saleDate: parsed.saleDate,
    quantitySold: round2(parsed.quantitySold),
    unit: parsed.unit,
    pricePerUnit: round2(parsed.pricePerUnit),
    grossRevenue,
    transportationCharges: transport,
    netRevenue,
    buyerName: parsed.buyerName || undefined,
    buyerPhone: parsed.buyerPhone || undefined,
    notes: parsed.notes || undefined,
    updatedAt: new Date().toISOString(),
  };

  await database.transaction('rw', [database.salesRecords, database.syncOutbox], async () => {
    await database.salesRecords.put(updated);
    await queueHarvestOutbox(database, 'sale_record', updated.id, 'upsert', generateId(), updated);
  });

  return updated;
}

export async function archiveSaleRecord(
  id: string,
  database: ManaPolamDB = db
): Promise<void> {
  const existing = await database.salesRecords.get(id);
  if (!existing) return;
  const archived: SaleRecord = {
    ...existing,
    archivedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await database.transaction('rw', [database.salesRecords, database.syncOutbox], async () => {
    await database.salesRecords.put(archived);
    await queueHarvestOutbox(
      database,
      'sale_record',
      archived.id,
      'archive',
      generateId(),
      archived
    );
  });
}
