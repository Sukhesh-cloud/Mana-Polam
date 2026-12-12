export type LanguageCode = 'en' | 'te';
export type ThemeMode = 'light' | 'dark';

export type SeasonTemplateCode = 'tolakari' | 'dalava' | 'summer' | 'custom';
export type SeasonStatus = 'planned' | 'active' | 'completed';
export type CropStatus = 'planned' | 'in_progress' | 'harvested' | 'completed';
export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'credit' | 'other';
export type ExpenseSourceType = 'manual' | 'labour_attendance';

export type ExpenseCategoryCode =
  | 'seeds'
  | 'labour'
  | 'fertilizers'
  | 'pesticides'
  | 'machinery'
  | 'irrigation'
  | 'harvesting'
  | 'post_harvesting'
  | 'transportation'
  | 'miscellaneous';

export interface Field {
  id: string;
  fieldCode: string;
  name: string;
  village: string;
  totalAcreage: number;
  surveyNumber?: string;
  latitude?: number;
  longitude?: number;
  notes?: string;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SeasonTemplate {
  id: string;
  code: SeasonTemplateCode;
  nameKey: string;
  defaultLabel: string;
  defaultStartMonth: number; // 1-12
  defaultEndMonth: number; // 1-12
  isActive: boolean;
  sortOrder: number;
}

export interface Season {
  id: string;
  fieldId: string;
  templateCode: SeasonTemplateCode;
  seasonName: string;
  calendarYear: number;
  yearLabel: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  status: SeasonStatus;
  notes?: string;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Crop {
  id: string;
  fieldId: string;
  seasonId: string;
  cropName: string;
  cropVariety?: string;
  cultivatedAcreage: number;
  cultivationStartDate: string; // YYYY-MM-DD
  sowingDate?: string;
  expectedHarvestDate?: string;
  actualHarvestDate?: string;
  status: CropStatus;
  remarks?: string;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseCategory {
  code: ExpenseCategoryCode;
  nameKey: string;
  defaultLabel: string;
  sortOrder: number;
  color: string;
  isSystem: boolean;
}

export interface ActivityCatalogItem {
  id: string;
  categoryCode: ExpenseCategoryCode;
  canonicalKey: string;
  displayName: string;
  nameKey?: string;
  isPredefined: boolean;
}

export interface Expense {
  id: string;
  expenseCode: string;
  cropId: string;
  fieldId: string;
  seasonId: string;
  expenseDate: string; // YYYY-MM-DD
  categoryCode: ExpenseCategoryCode;
  activityCatalogId?: string;
  activityDescription: string;
  activityNormalized: string;
  amountInr: number;
  quantity?: number;
  unit?: string;
  vendorOrPerson?: string;
  paymentMethod: PaymentMethod;
  notes?: string;
  receiptUrl?: string;
  sourceType: ExpenseSourceType;
  sourceAttendanceId?: string;
  clientTxId: string;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type WorkerType = 'male' | 'female' | 'other' | 'unspecified';
export type AttendanceEntryMode = 'group' | 'individual';
export type WagePaymentKind = 'wage_payment' | 'advance' | 'advance_settlement';

export interface Worker {
  id: string;
  name: string;
  phone?: string;
  workerType: WorkerType;
  defaultDailyWage?: number;
  notes?: string;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LabourAttendanceEntry {
  id: string;
  attendanceDate: string; // YYYY-MM-DD
  fieldId: string;
  seasonId: string;
  cropId: string;
  activityDescription: string;
  activityNormalized: string;
  entryMode: AttendanceEntryMode;
  workerId?: string;
  workerNameSnapshot?: string;
  workerType: WorkerType;
  workerCount: number;
  wagePerWorker: number;
  totalWageAmount: number;
  batchGroupId?: string;
  remarks?: string;
  clientTxId: string;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WagePayment {
  id: string;
  paymentDate: string; // YYYY-MM-DD
  paymentKind: WagePaymentKind;
  workerId?: string;
  attendanceEntryId?: string;
  batchGroupId?: string;
  amountPaid: number;
  paymentMethod: PaymentMethod;
  notes?: string;
  clientTxId: string;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type HarvestUnit = 'bags' | 'kg' | 'tonnes';

export interface HarvestRecord {
  id: string;
  cropId: string;
  fieldId: string;
  seasonId: string;
  harvestDate: string; // YYYY-MM-DD
  quantity: number;
  unit: HarvestUnit;
  numberOfBags?: number;
  avgWeightPerBagKg?: number;
  notes?: string;
  clientTxId: string;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SaleRecord {
  id: string;
  cropId: string;
  fieldId: string;
  seasonId: string;
  harvestId?: string;
  saleDate: string; // YYYY-MM-DD
  quantitySold: number;
  unit: HarvestUnit;
  pricePerUnit: number;
  grossRevenue: number;
  transportationCharges: number;
  netRevenue: number;
  buyerName?: string;
  buyerPhone?: string;
  notes?: string;
  clientTxId: string;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CropPnLSummary {
  cropId: string;
  cropName: string;
  cropVariety?: string;
  fieldId: string;
  fieldName: string;
  seasonId: string;
  seasonName: string;
  cultivatedAcreage: number;
  totalHarvestedBags: number;
  grossRevenue: number;
  transportationCharges: number;
  netRevenue: number;
  cultivationExpenditure: number; // includes harvesting & post-harvesting
  harvestingAndPostExpenditure: number;
  netProfitLoss: number;
  profitLossPerAcre: number;
}

export interface SyncOutboxItem {
  id: string;
  entityType:
    | 'field'
    | 'season'
    | 'crop'
    | 'expense'
    | 'season_template'
    | 'activity_catalog'
    | 'worker'
    | 'labour_attendance'
    | 'wage_payment'
    | 'harvest_record'
    | 'sale_record';
  entityId: string;
  operation: 'upsert' | 'archive';
  clientTxId: string;
  payload: unknown;
  createdAt: string;
  status: 'pending' | 'synced' | 'error';
  lastError?: string;
}

export interface AppSettings {
  id: 'app_settings';
  farmName: string;
  farmerName: string;
  language: LanguageCode;
  theme: ThemeMode;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  lastSyncedAt?: string | null;
  lastUsedCropId?: string | null;
  seededSampleData: boolean;
}

export interface ExpenseFilters {
  fieldId?: string;
  seasonId?: string;
  cropId?: string;
  categoryCode?: ExpenseCategoryCode | 'all';
  calendarYear?: number | 'all';
  seasonTemplate?: SeasonTemplateCode | 'all';
  dateFrom?: string;
  dateTo?: string;
  searchQuery?: string;
}

export interface CategoryAggregate {
  categoryCode: ExpenseCategoryCode;
  labelKey: string;
  defaultLabel: string;
  color: string;
  totalAmount: number;
  percentage: number;
  count: number;
}

export interface ActivityFieldBreakdown {
  fieldId: string;
  fieldName: string;
  totalAmount: number;
  count: number;
}

export interface ActivityAggregate {
  key: string; // `${categoryCode}::${activityNormalized}`
  categoryCode: ExpenseCategoryCode;
  activityNormalized: string;
  displayName: string;
  totalAmount: number;
  count: number;
  fieldCount: number;
  cropCount: number;
  fieldBreakdown: ActivityFieldBreakdown[];
}

export interface CropAggregate {
  cropId: string;
  cropName: string;
  cropVariety?: string;
  fieldId: string;
  fieldName: string;
  seasonId: string;
  seasonName: string;
  cultivatedAcreage: number;
  status: CropStatus;
  totalAmount: number;
  costPerAcre: number;
  count: number;
}

export interface FieldAggregate {
  fieldId: string;
  fieldCode: string;
  fieldName: string;
  village: string;
  totalAcreage: number;
  cultivatedAcreage: number;
  totalAmount: number;
  costPerAcre: number;
  count: number;
}

export interface SeasonAggregate {
  seasonId: string;
  seasonName: string;
  fieldId: string;
  fieldName: string;
  yearLabel: string;
  status: SeasonStatus;
  totalAmount: number;
  count: number;
}

export interface MonthlyAggregate {
  monthKey: string; // YYYY-MM
  label: string;
  totalAmount: number;
  count: number;
}

export interface DashboardKPIs {
  totalFields: number;
  totalFieldAcreage: number;
  totalCultivatedAcreage: number;
  activeSeasons: number;
  activeCrops: number;
  totalExpenditure: number;
  totalLabourExpenditure: number;
  totalFertilizerExpenditure: number;
  totalHarvestingExpenditure: number;
  pendingLabourPayments: number;
  averageCostPerAcre: number;
}

export interface WorkerLedgerSummary {
  worker: Worker;
  daysWorked: number;
  totalEarned: number;
  wagePaymentsTotal: number;
  advancesTotal: number;
  totalPaid: number;
  outstandingWages: number;
  advanceCredit: number; // > 0 when advances/payments exceed earned wages
}

export interface GroupAttendanceSessionSummary {
  sessionKey: string; // batchGroupId or entry.id
  batchGroupId?: string;
  attendanceDate: string;
  fieldId: string;
  seasonId: string;
  cropId: string;
  activityDescription: string;
  entries: LabourAttendanceEntry[];
  totalWorkers: number;
  totalWagesEarned: number;
  amountPaid: number;
  outstandingWages: number;
}
