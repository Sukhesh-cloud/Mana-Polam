import {
  Archive,
  ArrowLeft,
  Calendar,
  Edit2,
  MapPin,
  Plus,
  Sprout,
  TrendingUp,
  Users,
  Wheat,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { archiveHarvestRecord, archiveSaleRecord } from '../../db/harvestRepository';
import { useFarmData } from '../../db/useFarmData';
import { aggregateByActivity, aggregateByCategory } from '../../domain/aggregations';
import { formatDateDisplay, formatINR, formatNumberIN } from '../../domain/formatters';
import { computeCropPnL } from '../../domain/pnlAggregations';
import type { HarvestRecord, SaleRecord } from '../../domain/types';
import { CategoryIcon } from '../../shared/CategoryIcon';
import { StatusBadge } from '../../shared/StatusBadge';
import { HarvestFormModal } from '../harvest/HarvestFormModal';
import { SaleFormModal } from '../harvest/SaleFormModal';
import { AttendanceModal } from '../labour/AttendanceModal';
import { FieldWeatherCard } from '../weather/FieldWeatherCard';

interface CropDetailViewProps {
  cropId: string;
  onBack: () => void;
  onAddCropExpense: (cropId: string) => void;
}

export function CropDetailView({ cropId, onBack, onAddCropExpense }: CropDetailViewProps) {
  const { t } = useTranslation();
  const {
    crops,
    fields,
    seasons,
    activeExpenses,
    categories,
    activeAttendance,
    activeWorkers,
    activeHarvests,
    activeSales,
  } = useFarmData();
  const [tab, setTab] = useState<'transactions' | 'harvest' | 'timeline' | 'attendance'>(
    'transactions'
  );
  const [attendanceOpen, setAttendanceOpen] = useState(false);
  const [harvestModalOpen, setHarvestModalOpen] = useState(false);
  const [editingHarvest, setEditingHarvest] = useState<HarvestRecord | null>(null);
  const [saleModalOpen, setSaleModalOpen] = useState(false);
  const [editingSale, setEditingSale] = useState<SaleRecord | null>(null);

  const workersById = useMemo(
    () => new Map(activeWorkers.map((w) => [w.id, w])),
    [activeWorkers]
  );
  const fieldsById = useMemo(() => new Map(fields.map((f) => [f.id, f])), [fields]);
  const seasonsById = useMemo(() => new Map(seasons.map((s) => [s.id, s])), [seasons]);

  const cropAttendance = useMemo(
    () =>
      activeAttendance
        .filter((a) => a.cropId === cropId)
        .sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate)),
    [activeAttendance, cropId]
  );

  const cropHarvests = useMemo(
    () =>
      activeHarvests
        .filter((h) => h.cropId === cropId)
        .sort((a, b) => b.harvestDate.localeCompare(a.harvestDate)),
    [activeHarvests, cropId]
  );

  const cropSales = useMemo(
    () =>
      activeSales
        .filter((s) => s.cropId === cropId)
        .sort((a, b) => b.saleDate.localeCompare(a.saleDate)),
    [activeSales, cropId]
  );

  const crop = crops.find((c) => c.id === cropId);
  const field = crop ? fieldsById.get(crop.fieldId) : undefined;
  const season = crop ? seasonsById.get(crop.seasonId) : undefined;

  const pnl = useMemo(() => {
    if (!crop) return null;
    return computeCropPnL(
      crop,
      fieldsById,
      seasonsById,
      activeExpenses,
      activeHarvests,
      activeSales
    );
  }, [crop, fieldsById, seasonsById, activeExpenses, activeHarvests, activeSales]);

  const cropExpenses = useMemo(
    () =>
      activeExpenses
        .filter((e) => e.cropId === cropId)
        .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate)),
    [activeExpenses, cropId]
  );

  const totalSpent = useMemo(
    () => cropExpenses.reduce((sum, e) => sum + e.amountInr, 0),
    [cropExpenses]
  );

  const costPerAcre =
    crop && crop.cultivatedAcreage > 0 ? totalSpent / crop.cultivatedAcreage : 0;

  const categoryBreakdown = useMemo(
    () => aggregateByCategory(cropExpenses, categories),
    [cropExpenses, categories]
  );

  const activityBreakdown = useMemo(
    () => aggregateByActivity(cropExpenses, new Map(fields.map((f) => [f.id, f]))),
    [cropExpenses, fields]
  );

  if (!crop) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('common.back')}</span>
        </button>
        <div className="p-6 rounded-2xl bg-white dark:bg-stone-900 border">{t('errors.notFound')}</div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400 mb-1"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('common.back')}</span>
          </button>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Sprout className="w-6 h-6 text-emerald-700" />
              <span>
                {crop.cropName}
                {crop.cropVariety ? ` (${crop.cropVariety})` : ''}
              </span>
            </h1>
            <StatusBadge status={crop.status} />
          </div>
          <p className="text-sm text-stone-500 dark:text-stone-400 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" />
              {field?.name} ({field?.village})
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              {season?.seasonName}
            </span>
            <span>
              {formatNumberIN(crop.cultivatedAcreage)} {t('common.acres')}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => onAddCropExpense(crop.id)}
          className="min-h-[46px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm flex items-center gap-1.5 shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">{t('crops.detail.addCropExpense')}</span>
          <span className="sm:hidden">{t('nav.addExpense')}</span>
        </button>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-emerald-700 text-white shadow-sm">
          <div className="text-xs text-emerald-100">{t('crops.detail.totalSpent')}</div>
          <div className="text-2xl font-extrabold mt-1">{formatINR(totalSpent)}</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
          <div className="text-xs text-stone-500">{t('crops.detail.costPerAcre')}</div>
          <div className="text-xl font-extrabold mt-1 text-emerald-700 dark:text-emerald-400">
            {formatINR(costPerAcre)}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
          <div className="text-xs text-stone-500">{t('crops.sowingDate')}</div>
          <div className="text-base font-bold mt-1">{formatDateDisplay(crop.sowingDate)}</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
          <div className="text-xs text-stone-500">{t('crops.expectedHarvestDate')}</div>
          <div className="text-base font-bold mt-1">
            {formatDateDisplay(crop.actualHarvestDate ?? crop.expectedHarvestDate)}
          </div>
        </div>
      </div>

      {/* Category & Activity Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-3">
          <h2 className="font-bold text-base">{t('crops.detail.categoryBreakdown')}</h2>
          {categoryBreakdown.length === 0 ? (
            <p className="text-sm text-stone-500">{t('common.noData')}</p>
          ) : (
            <div className="space-y-2.5">
              {categoryBreakdown.map((cat) => (
                <div key={cat.categoryCode} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 font-semibold">
                      <span style={{ color: cat.color }}>
                        <CategoryIcon code={cat.categoryCode} className="w-4 h-4" />
                      </span>
                      {t(cat.labelKey, cat.defaultLabel)}
                    </span>
                    <span className="font-bold">
                      {formatINR(cat.totalAmount)}{' '}
                      <span className="text-xs text-stone-500 font-normal">
                        ({cat.percentage}%)
                      </span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${cat.percentage}%`, backgroundColor: cat.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-3">
          <h2 className="font-bold text-base">{t('crops.detail.activityBreakdown')}</h2>
          {activityBreakdown.length === 0 ? (
            <p className="text-sm text-stone-500">{t('common.noData')}</p>
          ) : (
            <div className="divide-y divide-stone-100 dark:divide-stone-800">
              {activityBreakdown.map((act) => (
                <div key={act.key} className="py-2 flex items-center justify-between text-sm">
                  <div>
                    <div className="font-semibold">{act.displayName}</div>
                    <div className="text-xs text-stone-500">
                      {t(`categories.${act.categoryCode}`)} ·{' '}
                      {t('expenses.entriesCount', { count: act.count })}
                    </div>
                  </div>
                  <div className="font-bold">{formatINR(act.totalAmount)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Crop Profit & Loss Summary (shown when harvest/sales exist or crop is harvested/completed) */}
      {pnl && (pnl.netRevenue > 0 || cropHarvests.length > 0 || crop.status === 'harvested' || crop.status === 'completed') && (
        <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm sm:text-base flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-700" />
              <span>{t('harvest.pnlTitle')}</span>
            </h2>
            <span className="text-xs text-stone-500">
              {t('harvest.harvestingIncluded', {
                amount: formatINR(pnl.harvestingAndPostExpenditure),
              })}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <div className="text-xs text-stone-500">{t('harvest.netRevenue')}</div>
              <div className="font-extrabold text-base text-emerald-700 dark:text-emerald-400">
                {formatINR(pnl.netRevenue)}
              </div>
            </div>
            <div>
              <div className="text-xs text-stone-500">{t('harvest.totalExpenses')}</div>
              <div className="font-extrabold text-base">{formatINR(pnl.cultivationExpenditure)}</div>
            </div>
            <div>
              <div className="text-xs text-stone-500">{t('harvest.netProfitLoss')}</div>
              <div
                className={`font-extrabold text-base ${
                  pnl.netProfitLoss >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {pnl.netProfitLoss >= 0 ? '+' : ''}
                {formatINR(pnl.netProfitLoss)}
              </div>
            </div>
            <div>
              <div className="text-xs text-stone-500">{t('harvest.profitPerAcre')}</div>
              <div
                className={`font-extrabold text-base ${
                  pnl.profitLossPerAcre >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {pnl.profitLossPerAcre >= 0 ? '+' : ''}
                {formatINR(pnl.profitLossPerAcre)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Transactions / Harvest & Sales / Timeline / Attendance Tabs */}
      <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 overflow-hidden">
        <div className="flex border-b border-stone-200 dark:border-stone-800 overflow-x-auto">
          {(
            [
              ['transactions', t('crops.detail.recentTransactions')],
              ['harvest', t('harvest.tabTitle')],
              ['timeline', t('crops.detail.timeline')],
              ['attendance', t('crops.detail.labourHistory')],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex-1 py-3 px-3 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap transition ${
                tab === id
                  ? 'border-emerald-700 text-emerald-700 dark:text-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/20'
                  : 'border-transparent text-stone-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-4">
          {tab === 'transactions' && (
            <div className="divide-y divide-stone-100 dark:divide-stone-800">
              {cropExpenses.length === 0 ? (
                <p className="text-sm text-stone-500 py-4 text-center">{t('common.noData')}</p>
              ) : (
                cropExpenses.map((exp) => (
                  <div key={exp.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate">
                        {exp.activityDescription}
                      </div>
                      <div className="text-xs text-stone-500">
                        {formatDateDisplay(exp.expenseDate)} ·{' '}
                        {t(`categories.${exp.categoryCode}`)} ·{' '}
                        {t(`paymentMethods.${exp.paymentMethod}`)}
                      </div>
                    </div>
                    <div className="font-bold text-sm shrink-0">
                      {formatINR(exp.amountInr)}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'harvest' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setEditingHarvest(null);
                    setHarvestModalOpen(true);
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl border border-emerald-700 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5"
                >
                  <Wheat className="w-3.5 h-3.5" />
                  <span>{t('harvest.recordHarvest')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingSale(null);
                    setSaleModalOpen(true);
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('harvest.recordSale')}</span>
                </button>
              </div>

              {/* Harvests */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase text-stone-500">
                  {t('harvest.recordHarvest')} ({cropHarvests.length})
                </h3>
                {cropHarvests.length === 0 ? (
                  <p className="text-xs text-stone-500">{t('common.noData')}</p>
                ) : (
                  <div className="divide-y divide-stone-100 dark:divide-stone-800">
                    {cropHarvests.map((h) => (
                      <div key={h.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold text-sm">
                            {formatNumberIN(h.quantity)} {t(`harvest.units.${h.unit}`)}
                            {h.avgWeightPerBagKg ? ` · ${h.avgWeightPerBagKg} kg/bag` : ''}
                          </div>
                          <div className="text-xs text-stone-500">
                            {formatDateDisplay(h.harvestDate)}
                            {h.notes ? ` · ${h.notes}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingHarvest(h);
                              setHarvestModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(t('common.confirmArchive'))) {
                                void archiveHarvestRecord(h.id);
                              }
                            }}
                            className="p-1.5 rounded-lg text-stone-400 hover:text-amber-700"
                          >
                            <Archive className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Sales */}
              <div className="space-y-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                <h3 className="text-xs font-bold uppercase text-stone-500">
                  {t('harvest.recordSale')} ({cropSales.length})
                </h3>
                {cropSales.length === 0 ? (
                  <p className="text-xs text-stone-500">{t('common.noData')}</p>
                ) : (
                  <div className="divide-y divide-stone-100 dark:divide-stone-800">
                    {cropSales.map((s) => (
                      <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold text-sm">
                            {formatNumberIN(s.quantitySold)} {s.unit} × {formatINR(s.pricePerUnit)}
                            {s.buyerName ? ` · ${s.buyerName}` : ''}
                          </div>
                          <div className="text-xs text-stone-500">
                            {formatDateDisplay(s.saleDate)} · {t('harvest.grossRevenue')}:{' '}
                            {formatINR(s.grossRevenue)} · Transport: {formatINR(s.transportationCharges)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-extrabold text-sm text-emerald-700 dark:text-emerald-400">
                            {formatINR(s.netRevenue)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSale(s);
                              setSaleModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(t('common.confirmArchive'))) {
                                void archiveSaleRecord(s.id);
                              }
                            }}
                            className="p-1.5 rounded-lg text-stone-400 hover:text-amber-700"
                          >
                            <Archive className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'timeline' && (
            <div className="space-y-3 pl-3 border-l-2 border-emerald-200 dark:border-emerald-800">
              <div className="text-xs text-stone-500">
                Cultivation started: <strong>{formatDateDisplay(crop.cultivationStartDate)}</strong>
              </div>
              {cropExpenses
                .slice()
                .reverse()
                .map((exp) => (
                  <div key={exp.id} className="relative pl-3">
                    <span className="absolute -left-[19px] top-1.5 w-2.5 h-2.5 rounded-full bg-emerald-600" />
                    <div className="text-xs text-stone-500">
                      {formatDateDisplay(exp.expenseDate)}
                    </div>
                    <div className="text-sm font-semibold">
                      {exp.activityDescription} — {formatINR(exp.amountInr)}
                    </div>
                  </div>
                ))}
            </div>
          )}

          {tab === 'attendance' && (
            <div className="space-y-3">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setAttendanceOpen(true)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('labour.recordAttendance')}</span>
                </button>
              </div>
              {cropAttendance.length === 0 ? (
                <div className="flex items-center gap-3 p-4 rounded-xl bg-stone-50 dark:bg-stone-800/50 text-sm text-stone-500">
                  <Users className="w-5 h-5 text-emerald-700 shrink-0" />
                  <span>{t('common.noData')}</span>
                </div>
              ) : (
                <div className="divide-y divide-stone-100 dark:divide-stone-800">
                  {cropAttendance.map((att) => {
                    const worker = att.workerId ? workersById.get(att.workerId) : undefined;
                    return (
                      <div key={att.id} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold text-sm">
                            {att.activityDescription}
                            {worker ? ` · ${worker.name}` : ''}
                          </div>
                          <div className="text-xs text-stone-500">
                            {formatDateDisplay(att.attendanceDate)} ·{' '}
                            {t(`labour.workerTypes.${att.workerType}`)} ({att.workerCount} ×{' '}
                            {formatINR(att.wagePerWorker)})
                          </div>
                        </div>
                        <div className="font-bold text-sm shrink-0">
                          {formatINR(att.totalWageAmount)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <AttendanceModal
        open={attendanceOpen}
        onClose={() => setAttendanceOpen(false)}
        defaultCropId={crop.id}
      />

      <HarvestFormModal
        open={harvestModalOpen}
        onClose={() => {
          setHarvestModalOpen(false);
          setEditingHarvest(null);
        }}
        cropId={crop.id}
        editing={editingHarvest}
      />

      <SaleFormModal
        open={saleModalOpen}
        onClose={() => {
          setSaleModalOpen(false);
          setEditingSale(null);
        }}
        cropId={crop.id}
        harvests={cropHarvests}
        editing={editingSale}
      />

      <FieldWeatherCard latitude={field?.latitude} longitude={field?.longitude} />
    </div>
  );
}
