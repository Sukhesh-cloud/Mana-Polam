import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const fieldInputSchema = z.object({
  fieldCode: z
    .string()
    .trim()
    .min(2, 'validation.fieldCodeRequired')
    .max(20, 'validation.maxLength20'),
  name: z.string().trim().min(2, 'validation.fieldNameRequired').max(80),
  village: z.string().trim().min(2, 'validation.villageRequired').max(80),
  totalAcreage: z.coerce
    .number({ invalid_type_error: 'validation.acreagePositive' })
    .positive('validation.acreagePositive')
    .max(10000, 'validation.acreageTooLarge'),
  surveyNumber: z.string().trim().max(40).optional().or(z.literal('')),
  latitude: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().min(-90).max(90).optional()
  ),
  longitude: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().min(-180).max(180).optional()
  ),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

export const seasonInputSchema = z
  .object({
    fieldId: z.string().min(1, 'validation.fieldRequired'),
    templateCode: z.enum(['tolakari', 'dalava', 'summer', 'custom']),
    seasonName: z.string().trim().min(2, 'validation.seasonNameRequired').max(80),
    calendarYear: z.coerce.number().int().min(2000).max(2100),
    yearLabel: z.string().trim().min(4).max(16),
    startDate: z.string().regex(isoDateRegex, 'validation.validDateRequired'),
    endDate: z.string().regex(isoDateRegex, 'validation.validDateRequired'),
    status: z.enum(['planned', 'active', 'completed']),
    notes: z.string().trim().max(500).optional().or(z.literal('')),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'validation.endDateAfterStart',
    path: ['endDate'],
  });

export const cropInputSchema = z
  .object({
    fieldId: z.string().min(1, 'validation.fieldRequired'),
    seasonId: z.string().min(1, 'validation.seasonRequired'),
    cropName: z.string().trim().min(2, 'validation.cropNameRequired').max(60),
    cropVariety: z.string().trim().max(80).optional().or(z.literal('')),
    cultivatedAcreage: z.coerce
      .number({ invalid_type_error: 'validation.acreagePositive' })
      .positive('validation.acreagePositive')
      .max(10000, 'validation.acreageTooLarge'),
    cultivationStartDate: z.string().regex(isoDateRegex, 'validation.validDateRequired'),
    sowingDate: z.string().regex(isoDateRegex).optional().or(z.literal('')),
    expectedHarvestDate: z.string().regex(isoDateRegex).optional().or(z.literal('')),
    actualHarvestDate: z.string().regex(isoDateRegex).optional().or(z.literal('')),
    status: z.enum(['planned', 'in_progress', 'harvested', 'completed']),
    remarks: z.string().trim().max(500).optional().or(z.literal('')),
  })
  .refine(
    (data) =>
      !data.actualHarvestDate || data.actualHarvestDate >= data.cultivationStartDate,
    {
      message: 'validation.harvestAfterStart',
      path: ['actualHarvestDate'],
    }
  );

export const expenseInputSchema = z.object({
  cropId: z.string().min(1, 'validation.cropRequired'),
  expenseDate: z.string().regex(isoDateRegex, 'validation.validDateRequired'),
  categoryCode: z.enum([
    'seeds',
    'labour',
    'fertilizers',
    'pesticides',
    'machinery',
    'irrigation',
    'harvesting',
    'post_harvesting',
    'transportation',
    'miscellaneous',
  ]),
  activityDescription: z
    .string()
    .trim()
    .min(2, 'validation.activityRequired')
    .max(120, 'validation.maxLength120'),
  amountInr: z.coerce
    .number({ invalid_type_error: 'validation.amountPositive' })
    .positive('validation.amountPositive')
    .max(100000000, 'validation.amountTooLarge'),
  quantity: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().positive('validation.quantityPositive').optional()
  ),
  unit: z.string().trim().max(30).optional().or(z.literal('')),
  vendorOrPerson: z.string().trim().max(80).optional().or(z.literal('')),
  paymentMethod: z.enum(['cash', 'upi', 'bank_transfer', 'credit', 'other']),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

export const workerInputSchema = z.object({
  name: z.string().trim().min(2, 'validation.workerNameRequired').max(80),
  phone: z.string().trim().max(20).optional().or(z.literal('')),
  workerType: z.enum(['male', 'female', 'other', 'unspecified']),
  defaultDailyWage: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().min(0, 'validation.wageNonNegative').max(100000).optional()
  ),
  notes: z.string().trim().max(400).optional().or(z.literal('')),
});

export const groupAttendanceRowSchema = z.object({
  workerType: z.enum(['male', 'female', 'other', 'unspecified']),
  workerCount: z.coerce.number().int().min(1, 'validation.workerCountPositive').max(1000),
  wagePerWorker: z.coerce.number().min(0, 'validation.wageNonNegative').max(100000),
});

export const groupAttendanceInputSchema = z.object({
  attendanceDate: z.string().regex(isoDateRegex, 'validation.validDateRequired'),
  cropId: z.string().min(1, 'validation.cropRequired'),
  activityDescription: z.string().trim().min(2, 'validation.activityRequired').max(120),
  rows: z.array(groupAttendanceRowSchema).min(1, 'validation.atLeastOneWorkerRow'),
  remarks: z.string().trim().max(500).optional().or(z.literal('')),
  immediatePaidAmount: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().min(0).max(10000000).optional()
  ),
  paymentMethod: z.enum(['cash', 'upi', 'bank_transfer', 'credit', 'other']).default('cash'),
});

export const individualAttendanceInputSchema = z.object({
  attendanceDate: z.string().regex(isoDateRegex, 'validation.validDateRequired'),
  cropId: z.string().min(1, 'validation.cropRequired'),
  workerId: z.string().min(1, 'validation.workerRequired'),
  activityDescription: z.string().trim().min(2, 'validation.activityRequired').max(120),
  wagePerWorker: z.coerce.number().min(0, 'validation.wageNonNegative').max(100000),
  remarks: z.string().trim().max(500).optional().or(z.literal('')),
  immediatePaidAmount: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().min(0).max(10000000).optional()
  ),
  paymentMethod: z.enum(['cash', 'upi', 'bank_transfer', 'credit', 'other']).default('cash'),
});

export const wagePaymentInputSchema = z
  .object({
    paymentDate: z.string().regex(isoDateRegex, 'validation.validDateRequired'),
    paymentKind: z.enum(['wage_payment', 'advance', 'advance_settlement']),
    workerId: z.string().optional(),
    attendanceEntryId: z.string().optional(),
    batchGroupId: z.string().optional(),
    amountPaid: z.coerce
      .number({ invalid_type_error: 'validation.amountPositive' })
      .positive('validation.amountPositive')
      .max(100000000, 'validation.amountTooLarge'),
    paymentMethod: z.enum(['cash', 'upi', 'bank_transfer', 'credit', 'other']),
    notes: z.string().trim().max(400).optional().or(z.literal('')),
  })
  .refine(
    (d) => Boolean(d.workerId || d.attendanceEntryId || d.batchGroupId),
    {
      message: 'validation.paymentTargetRequired',
      path: ['workerId'],
    }
  );

export const harvestInputSchema = z.object({
  cropId: z.string().min(1, 'validation.cropRequired'),
  harvestDate: z.string().regex(isoDateRegex, 'validation.validDateRequired'),
  quantity: z.coerce
    .number({ invalid_type_error: 'validation.quantityPositive' })
    .positive('validation.quantityPositive'),
  unit: z.enum(['bags', 'kg', 'tonnes']),
  numberOfBags: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().int().min(0).optional()
  ),
  avgWeightPerBagKg: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().positive().optional()
  ),
  notes: z.string().trim().max(400).optional().or(z.literal('')),
});

export const saleInputSchema = z.object({
  cropId: z.string().min(1, 'validation.cropRequired'),
  harvestId: z.string().optional().or(z.literal('')),
  saleDate: z.string().regex(isoDateRegex, 'validation.validDateRequired'),
  quantitySold: z.coerce
    .number({ invalid_type_error: 'validation.quantityPositive' })
    .positive('validation.quantityPositive'),
  unit: z.enum(['bags', 'kg', 'tonnes']),
  pricePerUnit: z.coerce.number().min(0, 'validation.wageNonNegative'),
  transportationCharges: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 0 : Number(v)),
    z.number().min(0)
  ),
  buyerName: z.string().trim().max(80).optional().or(z.literal('')),
  buyerPhone: z.string().trim().max(20).optional().or(z.literal('')),
  notes: z.string().trim().max(400).optional().or(z.literal('')),
});

export type FieldInput = z.infer<typeof fieldInputSchema>;
export type SeasonInput = z.infer<typeof seasonInputSchema>;
export type CropInput = z.infer<typeof cropInputSchema>;
export type ExpenseInput = z.infer<typeof expenseInputSchema>;
export type WorkerInput = z.infer<typeof workerInputSchema>;
export type GroupAttendanceInput = z.infer<typeof groupAttendanceInputSchema>;
export type IndividualAttendanceInput = z.infer<typeof individualAttendanceInputSchema>;
export type WagePaymentInput = z.infer<typeof wagePaymentInputSchema>;
export type HarvestInput = z.infer<typeof harvestInputSchema>;
export type SaleInput = z.infer<typeof saleInputSchema>;
