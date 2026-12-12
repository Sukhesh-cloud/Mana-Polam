import { formatMonthLabel } from './formatters';
import type {
  ActivityAggregate,
  CategoryAggregate,
  Crop,
  CropAggregate,
  DashboardKPIs,
  Expense,
  ExpenseCategory,
  ExpenseFilters,
  Field,
  FieldAggregate,
  MonthlyAggregate,
  Season,
  SeasonAggregate,
} from './types';

export function filterExpenses(
  expenses: Expense[],
  filters: ExpenseFilters,
  seasonsById: Map<string, Season>
): Expense[] {
  const query = filters.searchQuery?.trim().toLowerCase() ?? '';

  return expenses.filter((exp) => {
    if (exp.archivedAt) return false;
    if (filters.fieldId && filters.fieldId !== 'all' && exp.fieldId !== filters.fieldId) {
      return false;
    }
    if (filters.seasonId && filters.seasonId !== 'all' && exp.seasonId !== filters.seasonId) {
      return false;
    }
    if (filters.cropId && filters.cropId !== 'all' && exp.cropId !== filters.cropId) {
      return false;
    }
    if (
      filters.categoryCode &&
      filters.categoryCode !== 'all' &&
      exp.categoryCode !== filters.categoryCode
    ) {
      return false;
    }

    const season = seasonsById.get(exp.seasonId);
    if (
      filters.calendarYear &&
      filters.calendarYear !== 'all' &&
      season?.calendarYear !== filters.calendarYear
    ) {
      return false;
    }
    if (
      filters.seasonTemplate &&
      filters.seasonTemplate !== 'all' &&
      season?.templateCode !== filters.seasonTemplate
    ) {
      return false;
    }

    if (filters.dateFrom && exp.expenseDate < filters.dateFrom) return false;
    if (filters.dateTo && exp.expenseDate > filters.dateTo) return false;

    if (query) {
      const hay = [
        exp.activityDescription,
        exp.vendorOrPerson ?? '',
        exp.notes ?? '',
        exp.expenseCode,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(query)) return false;
    }

    return true;
  });
}

export function aggregateByCategory(
  expenses: Expense[],
  categories: ExpenseCategory[]
): CategoryAggregate[] {
  const catMap = new Map(categories.map((c) => [c.code, c]));
  const totals = new Map<string, { amount: number; count: number }>();
  let grandTotal = 0;

  for (const exp of expenses) {
    grandTotal += exp.amountInr;
    const prev = totals.get(exp.categoryCode) ?? { amount: 0, count: 0 };
    prev.amount += exp.amountInr;
    prev.count += 1;
    totals.set(exp.categoryCode, prev);
  }

  const results: CategoryAggregate[] = [];
  for (const [code, data] of totals.entries()) {
    const meta = catMap.get(code as ExpenseCategory['code']);
    results.push({
      categoryCode: code as ExpenseCategory['code'],
      labelKey: meta?.nameKey ?? `categories.${code}`,
      defaultLabel: meta?.defaultLabel ?? code,
      color: meta?.color ?? '#64748b',
      totalAmount: roundCurrency(data.amount),
      percentage: grandTotal > 0 ? Math.round((data.amount / grandTotal) * 1000) / 10 : 0,
      count: data.count,
    });
  }

  return results.sort((a, b) => b.totalAmount - a.totalAmount);
}

/**
 * Aggregates expenses dynamically by parent category + normalized activity description
 * across all fields, crops, and seasons.
 */
export function aggregateByActivity(
  expenses: Expense[],
  fieldsById: Map<string, Field>
): ActivityAggregate[] {
  const buckets = new Map<
    string,
    {
      categoryCode: Expense['categoryCode'];
      activityNormalized: string;
      displayName: string;
      totalAmount: number;
      count: number;
      cropIds: Set<string>;
      fieldTotals: Map<string, { amount: number; count: number }>;
    }
  >();

  for (const exp of expenses) {
    const key = `${exp.categoryCode}::${exp.activityNormalized}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        categoryCode: exp.categoryCode,
        activityNormalized: exp.activityNormalized,
        displayName: exp.activityDescription.trim(),
        totalAmount: 0,
        count: 0,
        cropIds: new Set<string>(),
        fieldTotals: new Map(),
      };
      buckets.set(key, bucket);
    }

    bucket.totalAmount += exp.amountInr;
    bucket.count += 1;
    bucket.cropIds.add(exp.cropId);

    const fEntry = bucket.fieldTotals.get(exp.fieldId) ?? { amount: 0, count: 0 };
    fEntry.amount += exp.amountInr;
    fEntry.count += 1;
    bucket.fieldTotals.set(exp.fieldId, fEntry);
  }

  const list: ActivityAggregate[] = [];
  for (const [key, b] of buckets.entries()) {
    const fieldBreakdown = Array.from(b.fieldTotals.entries())
      .map(([fieldId, stats]) => ({
        fieldId,
        fieldName: fieldsById.get(fieldId)?.name ?? 'Unknown Field',
        totalAmount: roundCurrency(stats.amount),
        count: stats.count,
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);

    list.push({
      key,
      categoryCode: b.categoryCode,
      activityNormalized: b.activityNormalized,
      displayName: b.displayName,
      totalAmount: roundCurrency(b.totalAmount),
      count: b.count,
      fieldCount: b.fieldTotals.size,
      cropCount: b.cropIds.size,
      fieldBreakdown,
    });
  }

  return list.sort((a, b) => b.totalAmount - a.totalAmount);
}

export function aggregateByCrop(
  expenses: Expense[],
  crops: Crop[],
  fieldsById: Map<string, Field>,
  seasonsById: Map<string, Season>
): CropAggregate[] {
  const totals = new Map<string, { amount: number; count: number }>();
  for (const exp of expenses) {
    const cur = totals.get(exp.cropId) ?? { amount: 0, count: 0 };
    cur.amount += exp.amountInr;
    cur.count += 1;
    totals.set(exp.cropId, cur);
  }

  const rows: CropAggregate[] = [];
  for (const crop of crops) {
    if (crop.archivedAt) continue;
    const stats = totals.get(crop.id);
    if (!stats && expenses.length > 0) {
      // Include crops with expenses or if no filter narrowed them out
      continue;
    }
    const amount = stats?.amount ?? 0;
    const count = stats?.count ?? 0;
    rows.push({
      cropId: crop.id,
      cropName: crop.cropName,
      cropVariety: crop.cropVariety,
      fieldId: crop.fieldId,
      fieldName: fieldsById.get(crop.fieldId)?.name ?? 'Unknown Field',
      seasonId: crop.seasonId,
      seasonName: seasonsById.get(crop.seasonId)?.seasonName ?? 'Unknown Season',
      cultivatedAcreage: crop.cultivatedAcreage,
      status: crop.status,
      totalAmount: roundCurrency(amount),
      costPerAcre:
        crop.cultivatedAcreage > 0 ? roundCurrency(amount / crop.cultivatedAcreage) : 0,
      count,
    });
  }

  return rows.sort((a, b) => b.totalAmount - a.totalAmount);
}

export function aggregateByField(
  expenses: Expense[],
  fields: Field[],
  crops: Crop[]
): FieldAggregate[] {
  const totals = new Map<string, { amount: number; count: number; cropIds: Set<string> }>();
  for (const exp of expenses) {
    const cur = totals.get(exp.fieldId) ?? { amount: 0, count: 0, cropIds: new Set() };
    cur.amount += exp.amountInr;
    cur.count += 1;
    cur.cropIds.add(exp.cropId);
    totals.set(exp.fieldId, cur);
  }

  const cropsById = new Map(crops.map((c) => [c.id, c]));
  const rows: FieldAggregate[] = [];

  for (const field of fields) {
    if (field.archivedAt) continue;
    const stats = totals.get(field.id);
    const amount = stats?.amount ?? 0;
    const count = stats?.count ?? 0;
    let cultivated = 0;
    if (stats) {
      for (const cid of stats.cropIds) {
        cultivated += cropsById.get(cid)?.cultivatedAcreage ?? 0;
      }
    }
    const divisor = cultivated > 0 ? cultivated : field.totalAcreage;
    rows.push({
      fieldId: field.id,
      fieldCode: field.fieldCode,
      fieldName: field.name,
      village: field.village,
      totalAcreage: field.totalAcreage,
      cultivatedAcreage: roundCurrency(cultivated),
      totalAmount: roundCurrency(amount),
      costPerAcre: divisor > 0 ? roundCurrency(amount / divisor) : 0,
      count,
    });
  }

  return rows.sort((a, b) => b.totalAmount - a.totalAmount);
}

export function aggregateBySeason(
  expenses: Expense[],
  seasons: Season[],
  fieldsById: Map<string, Field>
): SeasonAggregate[] {
  const totals = new Map<string, { amount: number; count: number }>();
  for (const exp of expenses) {
    const cur = totals.get(exp.seasonId) ?? { amount: 0, count: 0 };
    cur.amount += exp.amountInr;
    cur.count += 1;
    totals.set(exp.seasonId, cur);
  }

  const rows: SeasonAggregate[] = [];
  for (const season of seasons) {
    if (season.archivedAt) continue;
    const stats = totals.get(season.id);
    rows.push({
      seasonId: season.id,
      seasonName: season.seasonName,
      fieldId: season.fieldId,
      fieldName: fieldsById.get(season.fieldId)?.name ?? 'Unknown Field',
      yearLabel: season.yearLabel,
      status: season.status,
      totalAmount: roundCurrency(stats?.amount ?? 0),
      count: stats?.count ?? 0,
    });
  }

  return rows.sort((a, b) => b.totalAmount - a.totalAmount);
}

export function aggregateByMonth(expenses: Expense[], locale = 'en-IN'): MonthlyAggregate[] {
  const buckets = new Map<string, { amount: number; count: number }>();
  for (const exp of expenses) {
    const monthKey = exp.expenseDate.slice(0, 7);
    const cur = buckets.get(monthKey) ?? { amount: 0, count: 0 };
    cur.amount += exp.amountInr;
    cur.count += 1;
    buckets.set(monthKey, cur);
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, stats]) => ({
      monthKey,
      label: formatMonthLabel(monthKey, locale),
      totalAmount: roundCurrency(stats.amount),
      count: stats.count,
    }));
}

export function computeDashboardKPIs(
  fields: Field[],
  seasons: Season[],
  crops: Crop[],
  filteredExpenses: Expense[],
  filters: ExpenseFilters
): DashboardKPIs {
  const activeFields = fields.filter(
    (f) => !f.archivedAt && (!filters.fieldId || filters.fieldId === 'all' || f.id === filters.fieldId)
  );
  const activeSeasonsList = seasons.filter(
    (s) =>
      !s.archivedAt &&
      s.status === 'active' &&
      (!filters.fieldId || filters.fieldId === 'all' || s.fieldId === filters.fieldId) &&
      (!filters.calendarYear || filters.calendarYear === 'all' || s.calendarYear === filters.calendarYear)
  );
  const matchingCrops = crops.filter(
    (c) =>
      !c.archivedAt &&
      (!filters.fieldId || filters.fieldId === 'all' || c.fieldId === filters.fieldId) &&
      (!filters.seasonId || filters.seasonId === 'all' || c.seasonId === filters.seasonId) &&
      (!filters.cropId || filters.cropId === 'all' || c.id === filters.cropId)
  );

  const activeCropsList = matchingCrops.filter(
    (c) => c.status === 'in_progress' || c.status === 'planned'
  );

  let totalExpenditure = 0;
  let totalLabourExpenditure = 0;
  let totalFertilizerExpenditure = 0;
  let totalHarvestingExpenditure = 0;

  for (const exp of filteredExpenses) {
    totalExpenditure += exp.amountInr;
    if (exp.categoryCode === 'labour') totalLabourExpenditure += exp.amountInr;
    if (exp.categoryCode === 'fertilizers') totalFertilizerExpenditure += exp.amountInr;
    if (exp.categoryCode === 'harvesting' || exp.categoryCode === 'post_harvesting') {
      totalHarvestingExpenditure += exp.amountInr;
    }
  }

  const totalFieldAcreage = activeFields.reduce((sum, f) => sum + f.totalAcreage, 0);
  const totalCultivatedAcreage = activeCropsList.reduce(
    (sum, c) => sum + c.cultivatedAcreage,
    0
  );
  const effectiveAcreage =
    totalCultivatedAcreage > 0
      ? totalCultivatedAcreage
      : matchingCrops.reduce((sum, c) => sum + c.cultivatedAcreage, 0);

  return {
    totalFields: activeFields.length,
    totalFieldAcreage: roundCurrency(totalFieldAcreage),
    totalCultivatedAcreage: roundCurrency(totalCultivatedAcreage),
    activeSeasons: activeSeasonsList.length,
    activeCrops: activeCropsList.length,
    totalExpenditure: roundCurrency(totalExpenditure),
    totalLabourExpenditure: roundCurrency(totalLabourExpenditure),
    totalFertilizerExpenditure: roundCurrency(totalFertilizerExpenditure),
    totalHarvestingExpenditure: roundCurrency(totalHarvestingExpenditure),
    pendingLabourPayments: 0, // Populated in Stage 3 (Labour Attendance & Wage Payments)
    averageCostPerAcre:
      effectiveAcreage > 0 ? roundCurrency(totalExpenditure / effectiveAcreage) : 0,
  };
}

function roundCurrency(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}
