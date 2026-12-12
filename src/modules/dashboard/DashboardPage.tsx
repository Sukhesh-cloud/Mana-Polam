import {
  CalendarRange,
  ChevronRight,
  IndianRupee,
  MapPin,
  Pickaxe,
  Sprout,
  Users,
  Wallet,
  Wheat,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFarmData } from '../../db/useFarmData';
import {
  aggregateByActivity,
  aggregateByCategory,
  aggregateByCrop,
  aggregateByField,
  aggregateByMonth,
  computeDashboardKPIs,
  filterExpenses,
} from '../../domain/aggregations';
import { computeTotalPendingWages } from '../../domain/labourAggregations';
import { formatCompactINR, formatINR, formatNumberIN } from '../../domain/formatters';
import type { ExpenseFilters } from '../../domain/types';
import { StatusBadge } from '../../shared/StatusBadge';

interface DashboardPageProps {
  onOpenCrop: (cropId: string) => void;
  onAddExpense: () => void;
}

export function DashboardPage({ onOpenCrop, onAddExpense }: DashboardPageProps) {
  const { t, i18n } = useTranslation();
  const {
    activeFields,
    activeSeasons,
    activeCrops,
    categories,
    activeExpenses,
    activeWorkers,
    activeAttendance,
    activeWagePayments,
  } = useFarmData();

  const [filters, setFilters] = useState<ExpenseFilters>({
    calendarYear: 'all',
    seasonId: 'all',
    fieldId: 'all',
    cropId: 'all',
  });

  const fieldsById = useMemo(
    () => new Map(activeFields.map((f) => [f.id, f])),
    [activeFields]
  );
  const seasonsById = useMemo(
    () => new Map(activeSeasons.map((s) => [s.id, s])),
    [activeSeasons]
  );

  const availableYears = useMemo(() => {
    const years = new Set<number>(activeSeasons.map((s) => s.calendarYear));
    return Array.from(years).sort((a, b) => b - a);
  }, [activeSeasons]);

  const filteredExpenses = useMemo(
    () => filterExpenses(activeExpenses, filters, seasonsById),
    [activeExpenses, filters, seasonsById]
  );

  const kpis = useMemo(() => {
    const base = computeDashboardKPIs(
      activeFields,
      activeSeasons,
      activeCrops,
      filteredExpenses,
      filters
    );
    const pendingLabourPayments = computeTotalPendingWages(
      activeWorkers,
      activeAttendance,
      activeWagePayments,
      {
        fieldId: filters.fieldId,
        seasonId: filters.seasonId,
        cropId: filters.cropId,
      }
    );
    return { ...base, pendingLabourPayments };
  }, [
    activeFields,
    activeSeasons,
    activeCrops,
    filteredExpenses,
    filters,
    activeWorkers,
    activeAttendance,
    activeWagePayments,
  ]);

  const categoryData = useMemo(
    () =>
      aggregateByCategory(filteredExpenses, categories).map((c) => ({
        ...c,
        name: t(c.labelKey, c.defaultLabel),
      })),
    [filteredExpenses, categories, t]
  );

  const cropData = useMemo(
    () =>
      aggregateByCrop(filteredExpenses, activeCrops, fieldsById, seasonsById)
        .slice(0, 6)
        .map((c) => ({
          name: `${c.fieldName.split(' ')[0]} · ${c.cropName}`,
          amount: c.totalAmount,
        })),
    [filteredExpenses, activeCrops, fieldsById, seasonsById]
  );

  const fieldData = useMemo(
    () =>
      aggregateByField(filteredExpenses, activeFields, activeCrops).map((f) => ({
        name: f.fieldName,
        amount: f.totalAmount,
      })),
    [filteredExpenses, activeFields, activeCrops]
  );

  const monthlyData = useMemo(
    () => aggregateByMonth(filteredExpenses, i18n.language === 'te' ? 'te-IN' : 'en-IN'),
    [filteredExpenses, i18n.language]
  );

  const labourActivityData = useMemo(() => {
    const labourOnly = filteredExpenses.filter((e) => e.categoryCode === 'labour');
    return aggregateByActivity(labourOnly, fieldsById)
      .slice(0, 6)
      .map((a) => ({
        name: a.displayName,
        amount: a.totalAmount,
      }));
  }, [filteredExpenses, fieldsById]);

  const activeCropCards = useMemo(() => {
    const expByCrop = new Map<string, number>();
    for (const e of filteredExpenses) {
      expByCrop.set(e.cropId, (expByCrop.get(e.cropId) ?? 0) + e.amountInr);
    }
    return activeCrops
      .filter((c) => c.status === 'in_progress' || c.status === 'planned')
      .map((c) => ({
        crop: c,
        field: fieldsById.get(c.fieldId),
        season: seasonsById.get(c.seasonId),
        spent: expByCrop.get(c.id) ?? 0,
      }));
  }, [activeCrops, filteredExpenses, fieldsById, seasonsById]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">{t('dashboard.title')}</h1>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
            {t('dashboard.subtitle')}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <select
          value={filters.calendarYear === 'all' ? 'all' : String(filters.calendarYear ?? 'all')}
          onChange={(e) =>
            setFilters((f) => ({
              ...f,
              calendarYear: e.target.value === 'all' ? 'all' : Number(e.target.value),
            }))
          }
          className="min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-sm font-medium"
        >
          <option value="all">{t('dashboard.filters.year')}: {t('common.all')}</option>
          {availableYears.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>

        <select
          value={filters.fieldId ?? 'all'}
          onChange={(e) =>
            setFilters((f) => ({ ...f, fieldId: e.target.value, seasonId: 'all', cropId: 'all' }))
          }
          className="min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-sm font-medium"
        >
          <option value="all">{t('dashboard.filters.field')}: {t('common.all')}</option>
          {activeFields.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>

        <select
          value={filters.seasonId ?? 'all'}
          onChange={(e) => setFilters((f) => ({ ...f, seasonId: e.target.value, cropId: 'all' }))}
          className="min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-sm font-medium"
        >
          <option value="all">{t('dashboard.filters.season')}: {t('common.all')}</option>
          {activeSeasons.map((s) => (
            <option key={s.id} value={s.id}>
              {fieldsById.get(s.fieldId)?.name} · {s.seasonName}
            </option>
          ))}
        </select>

        <select
          value={filters.cropId ?? 'all'}
          onChange={(e) => setFilters((f) => ({ ...f, cropId: e.target.value }))}
          className="min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-sm font-medium"
        >
          <option value="all">{t('dashboard.filters.crop')}: {t('common.all')}</option>
          {activeCrops.map((c) => (
            <option key={c.id} value={c.id}>
              {fieldsById.get(c.fieldId)?.name} · {c.cropName}
            </option>
          ))}
        </select>
      </div>

      {/* Primary Total Card + Secondary KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-1 rounded-2xl bg-gradient-to-br from-emerald-700 to-emerald-900 text-white p-5 shadow-md flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-100">
              {t('dashboard.totalExpenditure')}
            </span>
            <IndianRupee className="w-5 h-5 text-amber-300" />
          </div>
          <div className="text-3xl font-extrabold mt-2">{formatINR(kpis.totalExpenditure)}</div>
          <div className="text-xs text-emerald-100 mt-2">
            {t('dashboard.avgCostPerAcre')}: <strong>{formatINR(kpis.averageCostPerAcre)}</strong>
          </div>
        </div>

        <div className="md:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <KpiCard
            icon={<MapPin className="w-4 h-4 text-emerald-700" />}
            label={t('dashboard.totalFields')}
            value={String(kpis.totalFields)}
            sub={`${formatNumberIN(kpis.totalFieldAcreage)} ${t('common.ac')}`}
          />
          <KpiCard
            icon={<Sprout className="w-4 h-4 text-emerald-700" />}
            label={t('dashboard.cultivatedAcreage')}
            value={`${formatNumberIN(kpis.totalCultivatedAcreage)} ${t('common.ac')}`}
            sub={`${kpis.activeCrops} ${t('dashboard.activeCrops').toLowerCase()}`}
          />
          <KpiCard
            icon={<CalendarRange className="w-4 h-4 text-sky-700" />}
            label={t('dashboard.activeSeasons')}
            value={String(kpis.activeSeasons)}
          />
          <KpiCard
            icon={<Users className="w-4 h-4 text-orange-600" />}
            label={t('dashboard.labourExpenditure')}
            value={formatINR(kpis.totalLabourExpenditure)}
          />
          <KpiCard
            icon={<Pickaxe className="w-4 h-4 text-blue-600" />}
            label={t('dashboard.fertilizerExpenditure')}
            value={formatINR(kpis.totalFertilizerExpenditure)}
          />
          <KpiCard
            icon={<Wheat className="w-4 h-4 text-amber-600" />}
            label={t('dashboard.harvestingExpenditure')}
            value={formatINR(kpis.totalHarvestingExpenditure)}
          />
          <KpiCard
            icon={<Wallet className="w-4 h-4 text-amber-600" />}
            label={t('dashboard.pendingLabour')}
            value={formatINR(kpis.pendingLabourPayments)}
          />
          <button
            type="button"
            onClick={onAddExpense}
            className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 font-bold text-sm flex flex-col items-center justify-center hover:bg-amber-100 transition"
          >
            <span>+ {t('nav.addExpense')}</span>
          </button>
        </div>
      </div>

      {/* Active Crops Quick Access */}
      {activeCropCards.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="font-bold text-base">{t('dashboard.activeCropsList')}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeCropCards.map(({ crop, field, season, spent }) => (
              <button
                key={crop.id}
                type="button"
                onClick={() => onOpenCrop(crop.id)}
                className="text-left rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 hover:border-emerald-600 transition flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm truncate">
                      {field?.name} · {crop.cropName}
                    </span>
                    <StatusBadge status={crop.status} />
                  </div>
                  <div className="text-xs text-stone-500 mt-1 truncate">
                    {crop.cropVariety ? `${crop.cropVariety} · ` : ''}
                    {season?.seasonName} · {formatNumberIN(crop.cultivatedAcreage)} {t('common.ac')}
                  </div>
                  <div className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400 mt-1.5">
                    {formatINR(spent)}
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-stone-400 shrink-0" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 5 Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Category Pie/Donut */}
        <ChartCard title={t('dashboard.charts.byCategory')}>
          {categoryData.length === 0 ? (
            <NoChartData label={t('common.noData')} />
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div className="w-full sm:w-1/2 h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="totalAmount"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={80}
                      paddingAngle={2}
                    >
                      {categoryData.map((entry) => (
                        <Cell key={entry.categoryCode} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val: number) => formatINR(val)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="w-full sm:w-1/2 space-y-1.5 text-xs">
                {categoryData.slice(0, 6).map((c) => (
                  <div key={c.categoryCode} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: c.color }}
                      />
                      <span className="truncate">{c.name}</span>
                    </span>
                    <span className="font-bold shrink-0">
                      {formatINR(c.totalAmount)} ({c.percentage}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </ChartCard>

        {/* 2. Monthly Trend */}
        <ChartCard title={t('dashboard.charts.monthlyTrend')}>
          {monthlyData.length === 0 ? (
            <NoChartData label={t('common.noData')} />
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyData}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis tickFormatter={formatCompactINR} tick={{ fontSize: 11 }} width={48} />
                  <Tooltip formatter={(val: number) => formatINR(val)} />
                  <Area
                    type="monotone"
                    dataKey="totalAmount"
                    stroke="#15803d"
                    fill="#16a34a"
                    fillOpacity={0.2}
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        {/* 3. Expense by Field */}
        <ChartCard title={t('dashboard.charts.byField')}>
          {fieldData.length === 0 ? (
            <NoChartData label={t('common.noData')} />
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={fieldData}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tickFormatter={formatCompactINR} tick={{ fontSize: 11 }} width={48} />
                  <Tooltip formatter={(val: number) => formatINR(val)} />
                  <Bar dataKey="amount" fill="#0d9488" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        {/* 4. Expense by Crop */}
        <ChartCard title={t('dashboard.charts.byCrop')}>
          {cropData.length === 0 ? (
            <NoChartData label={t('common.noData')} />
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cropData}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={formatCompactINR} tick={{ fontSize: 11 }} width={48} />
                  <Tooltip formatter={(val: number) => formatINR(val)} />
                  <Bar dataKey="amount" fill="#2563eb" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        {/* 5. Labour Expenditure by Activity */}
        <ChartCard title={t('dashboard.charts.labourByActivity')} className="lg:col-span-2">
          {labourActivityData.length === 0 ? (
            <NoChartData label={t('common.noData')} />
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={labourActivityData} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis type="number" tickFormatter={formatCompactINR} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(val: number) => formatINR(val)} />
                  <Bar dataKey="amount" fill="#ea580c" radius={[0, 8, 8, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>
      </div>
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="p-3.5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-1 text-xs text-stone-500 dark:text-stone-400">
        <span className="truncate font-medium">{label}</span>
        {icon}
      </div>
      <div className="mt-1.5">
        <div className="text-lg font-extrabold text-stone-900 dark:text-stone-100 truncate">
          {value}
        </div>
        {sub && <div className="text-[11px] text-stone-500 truncate">{sub}</div>}
      </div>
    </div>
  );
}

function ChartCard({
  title,
  children,
  className = '',
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-3 ${className}`}
    >
      <h3 className="font-bold text-sm sm:text-base">{title}</h3>
      {children}
    </div>
  );
}

function NoChartData({ label }: { label: string }) {
  return <div className="h-40 flex items-center justify-center text-sm text-stone-400">{label}</div>;
}
