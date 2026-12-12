import { describe, expect, it } from 'vitest';
import { DEFAULT_EXPENSE_CATEGORIES } from '../db/catalogDefaults';
import {
  aggregateByActivity,
  aggregateByCategory,
  aggregateByCrop,
  aggregateByField,
  aggregateByMonth,
  computeDashboardKPIs,
  filterExpenses,
} from './aggregations';
import { formatINR, normalizeActivityText } from './formatters';
import type { Crop, Expense, Field, Season } from './types';

const fields: Field[] = [
  {
    id: 'f1',
    fieldCode: 'FLD-001',
    name: 'Field A',
    village: 'V1',
    totalAcreage: 4,
    archivedAt: null,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'f2',
    fieldCode: 'FLD-002',
    name: 'Field B',
    village: 'V1',
    totalAcreage: 3,
    archivedAt: null,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'f3',
    fieldCode: 'FLD-003',
    name: 'Field C',
    village: 'V2',
    totalAcreage: 5,
    archivedAt: null,
    createdAt: '',
    updatedAt: '',
  },
];

const seasons: Season[] = [
  {
    id: 's1',
    fieldId: 'f1',
    templateCode: 'tolakari',
    seasonName: 'Tolakari 2026',
    calendarYear: 2026,
    yearLabel: '2026',
    startDate: '2026-06-01',
    endDate: '2026-10-31',
    status: 'active',
    archivedAt: null,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 's2',
    fieldId: 'f2',
    templateCode: 'tolakari',
    seasonName: 'Tolakari 2026',
    calendarYear: 2026,
    yearLabel: '2026',
    startDate: '2026-06-01',
    endDate: '2026-10-31',
    status: 'active',
    archivedAt: null,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 's3',
    fieldId: 'f3',
    templateCode: 'dalava',
    seasonName: 'Dalava 2026-27',
    calendarYear: 2026,
    yearLabel: '2026-27',
    startDate: '2026-11-01',
    endDate: '2027-04-30',
    status: 'active',
    archivedAt: null,
    createdAt: '',
    updatedAt: '',
  },
];

const crops: Crop[] = [
  {
    id: 'c1',
    fieldId: 'f1',
    seasonId: 's1',
    cropName: 'Paddy',
    cultivatedAcreage: 4,
    cultivationStartDate: '2026-06-15',
    status: 'in_progress',
    archivedAt: null,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'c2',
    fieldId: 'f2',
    seasonId: 's2',
    cropName: 'Paddy',
    cultivatedAcreage: 3,
    cultivationStartDate: '2026-06-15',
    status: 'in_progress',
    archivedAt: null,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'c3',
    fieldId: 'f3',
    seasonId: 's3',
    cropName: 'Paddy',
    cultivatedAcreage: 5,
    cultivationStartDate: '2026-11-10',
    status: 'in_progress',
    archivedAt: null,
    createdAt: '',
    updatedAt: '',
  },
];

const expenses: Expense[] = [
  {
    id: 'e1',
    expenseCode: 'EXP-1',
    cropId: 'c1',
    fieldId: 'f1',
    seasonId: 's1',
    expenseDate: '2026-07-10',
    categoryCode: 'labour',
    activityDescription: 'Transplantation',
    activityNormalized: normalizeActivityText('Transplantation'),
    amountInr: 4000,
    paymentMethod: 'cash',
    sourceType: 'manual',
    clientTxId: 'tx-1',
    archivedAt: null,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'e2',
    expenseCode: 'EXP-2',
    cropId: 'c2',
    fieldId: 'f2',
    seasonId: 's2',
    expenseDate: '2026-07-12',
    categoryCode: 'labour',
    activityDescription: '  transplantation ',
    activityNormalized: normalizeActivityText('  transplantation '),
    amountInr: 3000,
    paymentMethod: 'cash',
    sourceType: 'manual',
    clientTxId: 'tx-2',
    archivedAt: null,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'e3',
    expenseCode: 'EXP-3',
    cropId: 'c3',
    fieldId: 'f3',
    seasonId: 's3',
    expenseDate: '2026-12-05',
    categoryCode: 'labour',
    activityDescription: 'Transplantation',
    activityNormalized: normalizeActivityText('Transplantation'),
    amountInr: 5000,
    paymentMethod: 'upi',
    sourceType: 'manual',
    clientTxId: 'tx-3',
    archivedAt: null,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'e4',
    expenseCode: 'EXP-4',
    cropId: 'c1',
    fieldId: 'f1',
    seasonId: 's1',
    expenseDate: '2026-08-01',
    categoryCode: 'fertilizers',
    activityDescription: 'Urea',
    activityNormalized: normalizeActivityText('Urea'),
    amountInr: 2000,
    paymentMethod: 'cash',
    sourceType: 'manual',
    clientTxId: 'tx-4',
    archivedAt: null,
    createdAt: '',
    updatedAt: '',
  },
];

describe('Dynamic Expense & Labour Activity Aggregation', () => {
  it('aggregates parent Labour category and individual Transplantation activity across fields and seasons', () => {
    const fieldsById = new Map(fields.map((f) => [f.id, f]));
    const catAgg = aggregateByCategory(expenses, DEFAULT_EXPENSE_CATEGORIES);
    const labourCat = catAgg.find((c) => c.categoryCode === 'labour');
    expect(labourCat?.totalAmount).toBe(12000);
    expect(labourCat?.count).toBe(3);

    const actAgg = aggregateByActivity(expenses, fieldsById);
    const transplant = actAgg.find(
      (a) => a.categoryCode === 'labour' && a.activityNormalized === 'transplantation'
    );
    expect(transplant).toBeDefined();
    expect(transplant?.totalAmount).toBe(12000);
    expect(transplant?.fieldCount).toBe(3);
    expect(transplant?.cropCount).toBe(3);
    expect(transplant?.fieldBreakdown.map((b) => [b.fieldName, b.totalAmount])).toEqual([
      ['Field C', 5000],
      ['Field A', 4000],
      ['Field B', 3000],
    ]);
  });

  it('derives accurate crop cost per acre and dashboard KPIs', () => {
    const fieldsById = new Map(fields.map((f) => [f.id, f]));
    const seasonsById = new Map(seasons.map((s) => [s.id, s]));

    const cropAgg = aggregateByCrop(expenses, crops, fieldsById, seasonsById);
    const cropA = cropAgg.find((c) => c.cropId === 'c1');
    expect(cropA?.totalAmount).toBe(6000);
    expect(cropA?.costPerAcre).toBe(1500);

    const fieldAgg = aggregateByField(expenses, fields, crops);
    expect(fieldAgg.find((f) => f.fieldId === 'f1')?.totalAmount).toBe(6000);

    const monthly = aggregateByMonth(expenses);
    expect(monthly.map((m) => [m.monthKey, m.totalAmount])).toEqual([
      ['2026-07', 7000],
      ['2026-08', 2000],
      ['2026-12', 5000],
    ]);

    const kpis = computeDashboardKPIs(fields, seasons, crops, expenses, {});
    expect(kpis.totalFields).toBe(3);
    expect(kpis.totalCultivatedAcreage).toBe(12);
    expect(kpis.totalExpenditure).toBe(14000);
    expect(kpis.totalLabourExpenditure).toBe(12000);
    expect(kpis.totalFertilizerExpenditure).toBe(2000);
  });

  it('filters expenses by field, category, and date range', () => {
    const seasonsById = new Map(seasons.map((s) => [s.id, s]));
    const filtered = filterExpenses(
      expenses,
      { fieldId: 'f1', categoryCode: 'fertilizers', dateFrom: '2026-08-01' },
      seasonsById
    );
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe('e4');
  });

  it('formats INR in Indian numbering system cleanly', () => {
    expect(formatINR(124000)).toBe('₹1,24,000');
    expect(formatINR(12400.5)).toBe('₹12,400.50');
  });
});
