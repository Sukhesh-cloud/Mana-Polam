import { FileSpreadsheet, FileText } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFarmData } from '../../db/useFarmData';
import {
  aggregateByCategory,
  aggregateByField,
  aggregateBySeason,
} from '../../domain/aggregations';
import { formatDateDisplay, formatINR, formatNumberIN } from '../../domain/formatters';
import {
  computeGroupAttendanceSessions,
  computeTotalPendingWages,
  computeWorkerLedgers,
} from '../../domain/labourAggregations';
import { computeAllCropsPnL } from '../../domain/pnlAggregations';
import {
  exportReportToExcel,
  exportReportToPDF,
  type ReportTableData,
} from './exportUtils';

type ReportType =
  | 'farmSummary'
  | 'cropFinancial'
  | 'fieldFinancial'
  | 'seasonFinancial'
  | 'categoryExpense'
  | 'labourAttendance'
  | 'pendingWages';

export function ReportsPage() {
  const { t } = useTranslation();
  const {
    fields,
    activeFields,
    seasons,
    activeSeasons,
    activeCrops,
    categories,
    activeExpenses,
    activeWorkers,
    activeAttendance,
    activeWagePayments,
    activeHarvests,
    activeSales,
    settings,
  } = useFarmData();

  const [selectedReport, setSelectedReport] = useState<ReportType>('farmSummary');

  const fieldsById = useMemo(() => new Map(fields.map((f) => [f.id, f])), [fields]);
  const seasonsById = useMemo(() => new Map(seasons.map((s) => [s.id, s])), [seasons]);
  const cropsById = useMemo(
    () => new Map(activeCrops.map((c) => [c.id, c])),
    [activeCrops]
  );
  const workersById = useMemo(
    () => new Map(activeWorkers.map((w) => [w.id, w])),
    [activeWorkers]
  );

  const cropPnL = useMemo(
    () =>
      computeAllCropsPnL(
        activeCrops,
        fieldsById,
        seasonsById,
        activeExpenses,
        activeHarvests,
        activeSales
      ),
    [activeCrops, fieldsById, seasonsById, activeExpenses, activeHarvests, activeSales]
  );

  const fieldAgg = useMemo(
    () => aggregateByField(activeExpenses, activeFields, activeCrops),
    [activeExpenses, activeFields, activeCrops]
  );

  const seasonAgg = useMemo(
    () => aggregateBySeason(activeExpenses, activeSeasons, fieldsById),
    [activeExpenses, activeSeasons, fieldsById]
  );

  const categoryAgg = useMemo(
    () => aggregateByCategory(activeExpenses, categories),
    [activeExpenses, categories]
  );

  const workerLedgers = useMemo(
    () => computeWorkerLedgers(activeWorkers, activeAttendance, activeWagePayments),
    [activeWorkers, activeAttendance, activeWagePayments]
  );

  const groupSessions = useMemo(
    () => computeGroupAttendanceSessions(activeAttendance, activeWagePayments),
    [activeAttendance, activeWagePayments]
  );

  const pendingWagesTotal = useMemo(
    () => computeTotalPendingWages(activeWorkers, activeAttendance, activeWagePayments),
    [activeWorkers, activeAttendance, activeWagePayments]
  );

  const reportsMap = useMemo<Record<ReportType, ReportTableData>>(() => {
    const totalExpenditure = activeExpenses.reduce((s, e) => s + e.amountInr, 0);
    const totalNetRevenue = activeSales.reduce((s, sal) => s + sal.netRevenue, 0);
    const netProfitLoss = totalNetRevenue - totalExpenditure;

    const revenueByField = new Map<string, number>();
    const revenueBySeason = new Map<string, number>();
    for (const s of activeSales) {
      revenueByField.set(s.fieldId, (revenueByField.get(s.fieldId) ?? 0) + s.netRevenue);
      revenueBySeason.set(s.seasonId, (revenueBySeason.get(s.seasonId) ?? 0) + s.netRevenue);
    }

    return {
      farmSummary: {
        title: t('reports.types.farmSummary'),
        columns: ['Metric', 'Value'],
        rows: [
          ['Active Fields', activeFields.length],
          ['Total Field Acreage', `${formatNumberIN(activeFields.reduce((s, f) => s + f.totalAcreage, 0))} acres`],
          ['Active Seasons', activeSeasons.filter((s) => s.status === 'active').length],
          ['Active Crops', activeCrops.filter((c) => c.status === 'in_progress' || c.status === 'planned').length],
          ['Total Cultivation Expenditure', formatINR(totalExpenditure)],
          ['Total Net Sales Revenue', formatINR(totalNetRevenue)],
          ['Overall Net Profit / Loss', formatINR(netProfitLoss)],
          ['Pending Labour Wages', formatINR(pendingWagesTotal)],
        ],
      },
      cropFinancial: {
        title: t('reports.types.cropFinancial'),
        columns: ['Field', 'Season', 'Crop', 'Acres', 'Revenue', 'Expenditure', 'Net P/L', 'P/L per Acre'],
        rows: cropPnL.map((c) => [
          c.fieldName,
          c.seasonName,
          c.cropVariety ? `${c.cropName} (${c.cropVariety})` : c.cropName,
          c.cultivatedAcreage,
          formatINR(c.netRevenue),
          formatINR(c.cultivationExpenditure),
          formatINR(c.netProfitLoss),
          formatINR(c.profitLossPerAcre),
        ]),
      },
      fieldFinancial: {
        title: t('reports.types.fieldFinancial'),
        columns: ['Field ID', 'Field Name', 'Village', 'Acres', 'Revenue', 'Expenditure', 'Net P/L', 'Cost/Acre'],
        rows: fieldAgg.map((f) => {
          const rev = revenueByField.get(f.fieldId) ?? 0;
          return [
            f.fieldCode,
            f.fieldName,
            f.village,
            f.totalAcreage,
            formatINR(rev),
            formatINR(f.totalAmount),
            formatINR(rev - f.totalAmount),
            formatINR(f.costPerAcre),
          ];
        }),
      },
      seasonFinancial: {
        title: t('reports.types.seasonFinancial'),
        columns: ['Field', 'Season', 'Year', 'Status', 'Revenue', 'Expenditure', 'Net P/L'],
        rows: seasonAgg.map((s) => {
          const rev = revenueBySeason.get(s.seasonId) ?? 0;
          return [
            s.fieldName,
            s.seasonName,
            s.yearLabel,
            t(`status.${s.status}`),
            formatINR(rev),
            formatINR(s.totalAmount),
            formatINR(rev - s.totalAmount),
          ];
        }),
      },
      categoryExpense: {
        title: t('reports.types.categoryExpense'),
        columns: ['Category', 'Entries', 'Share (%)', 'Total Amount'],
        rows: categoryAgg.map((c) => [
          t(c.labelKey, c.defaultLabel),
          c.count,
          `${c.percentage}%`,
          formatINR(c.totalAmount),
        ]),
      },
      labourAttendance: {
        title: t('reports.types.labourAttendance'),
        columns: ['Date', 'Field', 'Crop', 'Activity', 'Mode / Worker', 'Workers', 'Wage/Worker', 'Total Wage'],
        rows: activeAttendance.map((a) => [
          formatDateDisplay(a.attendanceDate),
          fieldsById.get(a.fieldId)?.name ?? 'Field',
          cropsById.get(a.cropId)?.cropName ?? 'Crop',
          a.activityDescription,
          a.workerId
            ? workersById.get(a.workerId)?.name ?? a.workerNameSnapshot ?? 'Worker'
            : `${t('labour.mode.group')} (${t(`labour.workerTypes.${a.workerType}`)})`,
          a.workerCount,
          formatINR(a.wagePerWorker),
          formatINR(a.totalWageAmount),
        ]),
      },
      pendingWages: {
        title: t('reports.types.pendingWages'),
        columns: ['Type', 'Name / Session', 'Date', 'Earned', 'Paid', 'Pending'],
        rows: [
          ...groupSessions
            .filter((s) => s.outstandingWages > 0)
            .map((s) => [
              'Group Session',
              `${fieldsById.get(s.fieldId)?.name ?? ''} · ${s.activityDescription}`,
              formatDateDisplay(s.attendanceDate),
              formatINR(s.totalWagesEarned),
              formatINR(s.amountPaid),
              formatINR(s.outstandingWages),
            ]),
          ...workerLedgers
            .filter((w) => w.outstandingWages > 0)
            .map((w) => [
              'Worker',
              w.worker.name,
              `${w.daysWorked} days`,
              formatINR(w.totalEarned),
              formatINR(w.totalPaid),
              formatINR(w.outstandingWages),
            ]),
        ],
      },
    };
  }, [
    t,
    activeFields,
    activeSeasons,
    activeCrops,
    activeExpenses,
    activeSales,
    activeAttendance,
    cropPnL,
    fieldAgg,
    seasonAgg,
    categoryAgg,
    groupSessions,
    workerLedgers,
    pendingWagesTotal,
    fieldsById,
    cropsById,
    workersById,
  ]);

  const currentTable = reportsMap[selectedReport];
  const farmName = settings?.farmName ?? 'Mana Polam';
  const dateTag = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('reports.title')}</h1>
          <p className="text-sm text-stone-500 dark:text-stone-400">{t('reports.subtitle')}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              exportReportToExcel(`mana-polam-${selectedReport}-${dateTag}`, [
                currentTable,
              ])
            }
            className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm flex items-center gap-2 shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>{t('reports.exportExcel')}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              exportReportToPDF(
                `mana-polam-${selectedReport}-${dateTag}`,
                farmName,
                currentTable
              )
            }
            className="min-h-[44px] px-4 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 font-bold text-sm flex items-center gap-2"
          >
            <FileText className="w-4 h-4" />
            <span>{t('reports.exportPdf')}</span>
          </button>
        </div>
      </div>

      {/* Report Selector Chips */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(Object.keys(reportsMap) as ReportType[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setSelectedReport(key)}
            className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap border transition ${
              selectedReport === key
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300'
            }`}
          >
            {reportsMap[key].title}
          </button>
        ))}
      </div>

      {/* Report Table Preview */}
      <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 overflow-hidden">
        <div className="px-4 py-3 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
          <h2 className="font-bold text-base">{currentTable.title}</h2>
          <span className="text-xs text-stone-500">{currentTable.rows.length} rows</span>
        </div>

        {currentTable.rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-stone-500">{t('common.noData')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-stone-50 dark:bg-stone-800/70 text-xs uppercase text-stone-500">
                <tr>
                  {currentTable.columns.map((col) => (
                    <th key={col} className="px-4 py-3 font-bold whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                {currentTable.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-stone-50/70 dark:hover:bg-stone-800/30">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-4 py-3 whitespace-nowrap font-medium">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
