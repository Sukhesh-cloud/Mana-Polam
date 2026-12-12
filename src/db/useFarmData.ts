import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from './database';

export function useFarmData() {
  const fields = useLiveQuery(() => db.fields.toArray(), [], []);
  const seasonTemplates = useLiveQuery(
    () => db.seasonTemplates.orderBy('sortOrder').toArray(),
    [],
    []
  );
  const seasons = useLiveQuery(() => db.seasons.toArray(), [], []);
  const crops = useLiveQuery(() => db.crops.toArray(), [], []);
  const categories = useLiveQuery(
    () => db.expenseCategories.orderBy('sortOrder').toArray(),
    [],
    []
  );
  const activityCatalog = useLiveQuery(() => db.activityCatalog.toArray(), [], []);
  const expenses = useLiveQuery(
    () => db.expenses.orderBy('expenseDate').reverse().toArray(),
    [],
    []
  );
  const workers = useLiveQuery(() => db.workers.toArray(), [], []);
  const labourAttendance = useLiveQuery(
    () => db.labourAttendance.orderBy('attendanceDate').reverse().toArray(),
    [],
    []
  );
  const wagePayments = useLiveQuery(
    () => db.wagePayments.orderBy('paymentDate').reverse().toArray(),
    [],
    []
  );
  const harvestRecords = useLiveQuery(
    () => db.harvestRecords.orderBy('harvestDate').reverse().toArray(),
    [],
    []
  );
  const salesRecords = useLiveQuery(
    () => db.salesRecords.orderBy('saleDate').reverse().toArray(),
    [],
    []
  );
  const pendingOutboxCount = useLiveQuery(
    () => db.syncOutbox.where('status').equals('pending').count(),
    [],
    0
  );
  const settings = useLiveQuery(() => db.settings.get('app_settings'), [], undefined);

  const activeFields = useMemo(() => fields.filter((f) => !f.archivedAt), [fields]);
  const activeSeasons = useMemo(() => seasons.filter((s) => !s.archivedAt), [seasons]);
  const activeCrops = useMemo(() => crops.filter((c) => !c.archivedAt), [crops]);
  const activeExpenses = useMemo(() => expenses.filter((e) => !e.archivedAt), [expenses]);
  const activeWorkers = useMemo(() => workers.filter((w) => !w.archivedAt), [workers]);
  const activeAttendance = useMemo(
    () => labourAttendance.filter((a) => !a.archivedAt),
    [labourAttendance]
  );
  const activeWagePayments = useMemo(
    () => wagePayments.filter((p) => !p.archivedAt),
    [wagePayments]
  );
  const activeHarvests = useMemo(
    () => harvestRecords.filter((h) => !h.archivedAt),
    [harvestRecords]
  );
  const activeSales = useMemo(
    () => salesRecords.filter((s) => !s.archivedAt),
    [salesRecords]
  );

  return {
    fields,
    activeFields,
    seasonTemplates,
    seasons,
    activeSeasons,
    crops,
    activeCrops,
    categories,
    activityCatalog,
    expenses,
    activeExpenses,
    workers,
    activeWorkers,
    labourAttendance,
    activeAttendance,
    wagePayments,
    activeWagePayments,
    harvestRecords,
    activeHarvests,
    salesRecords,
    activeSales,
    pendingOutboxCount,
    settings,
  };
}
