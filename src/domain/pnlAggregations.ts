import type {
  Crop,
  CropPnLSummary,
  Expense,
  Field,
  HarvestRecord,
  SaleRecord,
  Season,
} from './types';

function round2(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

/**
 * Computes Profit & Loss for a single crop.
 * Explicitly includes harvesting & post-harvesting expenses in cultivationExpenditure.
 */
export function computeCropPnL(
  crop: Crop,
  fieldsById: Map<string, Field>,
  seasonsById: Map<string, Season>,
  expenses: Expense[],
  harvests: HarvestRecord[],
  sales: SaleRecord[]
): CropPnLSummary {
  const cropExpenses = expenses.filter((e) => !e.archivedAt && e.cropId === crop.id);
  const cropHarvests = harvests.filter((h) => !h.archivedAt && h.cropId === crop.id);
  const cropSales = sales.filter((s) => !s.archivedAt && s.cropId === crop.id);

  let cultivationExpenditure = 0;
  let harvestingAndPostExpenditure = 0;

  for (const e of cropExpenses) {
    cultivationExpenditure += e.amountInr;
    if (e.categoryCode === 'harvesting' || e.categoryCode === 'post_harvesting') {
      harvestingAndPostExpenditure += e.amountInr;
    }
  }

  const totalHarvestedBags = cropHarvests.reduce((sum, h) => {
    if (h.numberOfBags !== undefined) return sum + h.numberOfBags;
    return h.unit === 'bags' ? sum + h.quantity : sum;
  }, 0);

  let grossRevenue = 0;
  let transportationCharges = 0;
  let netRevenue = 0;

  for (const s of cropSales) {
    grossRevenue += s.grossRevenue;
    transportationCharges += s.transportationCharges;
    netRevenue += s.netRevenue;
  }

  const netProfitLoss = round2(netRevenue - cultivationExpenditure);
  const profitLossPerAcre =
    crop.cultivatedAcreage > 0 ? round2(netProfitLoss / crop.cultivatedAcreage) : 0;

  return {
    cropId: crop.id,
    cropName: crop.cropName,
    cropVariety: crop.cropVariety,
    fieldId: crop.fieldId,
    fieldName: fieldsById.get(crop.fieldId)?.name ?? 'Field',
    seasonId: crop.seasonId,
    seasonName: seasonsById.get(crop.seasonId)?.seasonName ?? 'Season',
    cultivatedAcreage: crop.cultivatedAcreage,
    totalHarvestedBags,
    grossRevenue: round2(grossRevenue),
    transportationCharges: round2(transportationCharges),
    netRevenue: round2(netRevenue),
    cultivationExpenditure: round2(cultivationExpenditure),
    harvestingAndPostExpenditure: round2(harvestingAndPostExpenditure),
    netProfitLoss,
    profitLossPerAcre,
  };
}

export function computeAllCropsPnL(
  crops: Crop[],
  fieldsById: Map<string, Field>,
  seasonsById: Map<string, Season>,
  expenses: Expense[],
  harvests: HarvestRecord[],
  sales: SaleRecord[]
): CropPnLSummary[] {
  return crops
    .filter((c) => !c.archivedAt)
    .map((crop) =>
      computeCropPnL(crop, fieldsById, seasonsById, expenses, harvests, sales)
    )
    .sort((a, b) => b.netRevenue - a.netRevenue || b.cultivationExpenditure - a.cultivationExpenditure);
}
