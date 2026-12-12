import {
  Archive,
  ChevronDown,
  ChevronRight,
  Edit2,
  Filter,
  IndianRupee,
  Plus,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { archiveExpense } from '../../db/repository';
import { useFarmData } from '../../db/useFarmData';
import {
  aggregateByActivity,
  aggregateByCategory,
  aggregateByCrop,
  aggregateByField,
  aggregateBySeason,
  filterExpenses,
} from '../../domain/aggregations';
import { formatDateDisplay, formatINR, formatNumberIN } from '../../domain/formatters';
import type { Expense, ExpenseCategoryCode, ExpenseFilters } from '../../domain/types';
import { CategoryIcon } from '../../shared/CategoryIcon';
import { EmptyState } from '../../shared/EmptyState';

type ExpenseViewMode =
  | 'transactions'
  | 'byCategory'
  | 'byActivity'
  | 'byField'
  | 'bySeason'
  | 'byCrop';

interface ExpensesPageProps {
  onAddExpense: () => void;
  onEditExpense: (expense: Expense) => void;
  onOpenCrop: (cropId: string) => void;
}

export function ExpensesPage({
  onAddExpense,
  onEditExpense,
  onOpenCrop,
}: ExpensesPageProps) {
  const { t } = useTranslation();
  const { fields, activeFields, seasons, activeSeasons, crops, activeCrops, categories, activeExpenses } =
    useFarmData();

  const [viewMode, setViewMode] = useState<ExpenseViewMode>('transactions');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [expandedActivityKey, setExpandedActivityKey] = useState<string | null>(null);
  const [expandedCategoryCode, setExpandedCategoryCode] = useState<ExpenseCategoryCode | null>(
    null
  );
  const [filters, setFilters] = useState<ExpenseFilters>({
    fieldId: 'all',
    seasonId: 'all',
    cropId: 'all',
    categoryCode: 'all',
    dateFrom: '',
    dateTo: '',
    searchQuery: '',
  });

  const fieldsById = useMemo(() => new Map(fields.map((f) => [f.id, f])), [fields]);
  const seasonsById = useMemo(() => new Map(seasons.map((s) => [s.id, s])), [seasons]);
  const cropsById = useMemo(() => new Map(crops.map((c) => [c.id, c])), [crops]);
  const categoriesByCode = useMemo(
    () => new Map(categories.map((c) => [c.code, c])),
    [categories]
  );

  const filteredExpenses = useMemo(
    () => filterExpenses(activeExpenses, filters, seasonsById),
    [activeExpenses, filters, seasonsById]
  );

  const totalShown = useMemo(
    () => filteredExpenses.reduce((sum, e) => sum + e.amountInr, 0),
    [filteredExpenses]
  );

  const categoryAgg = useMemo(
    () => aggregateByCategory(filteredExpenses, categories),
    [filteredExpenses, categories]
  );
  const activityAgg = useMemo(
    () => aggregateByActivity(filteredExpenses, fieldsById),
    [filteredExpenses, fieldsById]
  );
  const fieldAgg = useMemo(
    () => aggregateByField(filteredExpenses, activeFields, activeCrops),
    [filteredExpenses, activeFields, activeCrops]
  );
  const seasonAgg = useMemo(
    () => aggregateBySeason(filteredExpenses, activeSeasons, fieldsById),
    [filteredExpenses, activeSeasons, fieldsById]
  );
  const cropAgg = useMemo(
    () => aggregateByCrop(filteredExpenses, activeCrops, fieldsById, seasonsById),
    [filteredExpenses, activeCrops, fieldsById, seasonsById]
  );

  const hasActiveFilters =
    filters.fieldId !== 'all' ||
    filters.seasonId !== 'all' ||
    filters.cropId !== 'all' ||
    filters.categoryCode !== 'all' ||
    Boolean(filters.dateFrom) ||
    Boolean(filters.dateTo) ||
    Boolean(filters.searchQuery);

  function clearAllFilters() {
    setFilters({
      fieldId: 'all',
      seasonId: 'all',
      cropId: 'all',
      categoryCode: 'all',
      dateFrom: '',
      dateTo: '',
      searchQuery: '',
    });
  }

  async function handleArchive(exp: Expense) {
    if (window.confirm(t('common.confirmArchive'))) {
      await archiveExpense(exp.id);
    }
  }

  const views: { id: ExpenseViewMode; label: string }[] = [
    { id: 'transactions', label: t('expenses.views.transactions') },
    { id: 'byCategory', label: t('expenses.views.byCategory') },
    { id: 'byActivity', label: t('expenses.views.byActivity') },
    { id: 'byField', label: t('expenses.views.byField') },
    { id: 'bySeason', label: t('expenses.views.bySeason') },
    { id: 'byCrop', label: t('expenses.views.byCrop') },
  ];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('expenses.title')}</h1>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            {t('expenses.totalShown')}:{' '}
            <strong className="text-emerald-700 dark:text-emerald-400 text-base">
              {formatINR(totalShown)}
            </strong>{' '}
            · {t('expenses.entriesCount', { count: filteredExpenses.length })}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            className={`min-h-[44px] px-3.5 rounded-xl border text-sm font-semibold flex items-center gap-1.5 ${
              hasActiveFilters
                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200'
                : 'border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900'
            }`}
          >
            <Filter className="w-4 h-4" />
            <span>{t('common.filter')}</span>
          </button>
          <button
            type="button"
            onClick={onAddExpense}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>{t('expenses.quickAdd')}</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={filters.searchQuery ?? ''}
          onChange={(e) => setFilters((f) => ({ ...f, searchQuery: e.target.value }))}
          placeholder={t('common.search')}
          className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />
      </div>

      {/* Collapsible Filter Panel */}
      {filtersOpen && (
        <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <select
              value={filters.fieldId ?? 'all'}
              onChange={(e) =>
                setFilters((f) => ({ ...f, fieldId: e.target.value, cropId: 'all' }))
              }
              className="min-h-[42px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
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
              onChange={(e) => setFilters((f) => ({ ...f, seasonId: e.target.value }))}
              className="min-h-[42px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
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
              className="min-h-[42px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
            >
              <option value="all">{t('dashboard.filters.crop')}: {t('common.all')}</option>
              {activeCrops.map((c) => (
                <option key={c.id} value={c.id}>
                  {fieldsById.get(c.fieldId)?.name} · {c.cropName}
                  {c.cropVariety ? ` (${c.cropVariety})` : ''}
                </option>
              ))}
            </select>

            <select
              value={filters.categoryCode ?? 'all'}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  categoryCode: e.target.value as ExpenseCategoryCode | 'all',
                }))
              }
              className="min-h-[42px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
            >
              <option value="all">{t('expenses.category')}: {t('common.all')}</option>
              {categories.map((cat) => (
                <option key={cat.code} value={cat.code}>
                  {t(cat.nameKey, cat.defaultLabel)}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <span className="text-xs text-stone-500 shrink-0">{t('expenses.dateFrom')}</span>
              <input
                type="date"
                value={filters.dateFrom ?? ''}
                onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value }))}
                className="flex-1 min-h-[42px] px-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-stone-500 shrink-0">{t('expenses.dateTo')}</span>
              <input
                type="date"
                value={filters.dateTo ?? ''}
                onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value }))}
                className="flex-1 min-h-[42px] px-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
              />
            </div>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-xs font-bold text-emerald-700 dark:text-emerald-400"
            >
              {t('common.clearFilters')}
            </button>
          )}
        </div>
      )}

      {/* View Mode Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {views.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setViewMode(v.id)}
            className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap border transition ${
              viewMode === v.id
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300'
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {filteredExpenses.length === 0 ? (
        <EmptyState
          icon={<IndianRupee className="w-6 h-6" />}
          title={t('common.noData')}
          action={
            <button
              type="button"
              onClick={onAddExpense}
              className="min-h-[46px] px-5 rounded-xl bg-emerald-700 text-white font-bold text-sm"
            >
              + {t('expenses.quickAdd')}
            </button>
          }
        />
      ) : (
        <>
          {viewMode === 'transactions' && (
            <div className="space-y-2.5">
              {filteredExpenses.map((exp) => {
                const field = fieldsById.get(exp.fieldId);
                const season = seasonsById.get(exp.seasonId);
                const crop = cropsById.get(exp.cropId);
                const cat = categoriesByCode.get(exp.categoryCode);

                return (
                  <div
                    key={exp.id}
                    className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-stone-100 dark:bg-stone-800"
                        style={{ color: cat?.color ?? '#15803d' }}
                      >
                        <CategoryIcon code={exp.categoryCode} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm sm:text-base truncate">
                            {exp.activityDescription}
                          </span>
                          {exp.sourceType === 'labour_attendance' && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-200">
                              {t('labour.fromAttendance')}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 flex flex-wrap gap-x-2">
                          <span>{formatDateDisplay(exp.expenseDate)}</span>
                          <span>·</span>
                          <span>{t(`categories.${exp.categoryCode}`)}</span>
                          <span>·</span>
                          <span className="font-medium text-stone-700 dark:text-stone-300">
                            {field?.name} ({crop?.cropName})
                          </span>
                          {season && (
                            <>
                              <span>·</span>
                              <span>{season.seasonName}</span>
                            </>
                          )}
                        </div>
                        {(exp.quantity || exp.vendorOrPerson || exp.notes) && (
                          <div className="text-xs text-stone-500 mt-1">
                            {exp.quantity ? `${exp.quantity} ${exp.unit ?? ''} ` : ''}
                            {exp.vendorOrPerson ? `· ${exp.vendorOrPerson} ` : ''}
                            {exp.notes ? `· ${exp.notes}` : ''}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <div className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                        {formatINR(exp.amountInr)}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditExpense(exp)}
                          aria-label={t('common.edit')}
                          className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleArchive(exp)}
                          aria-label={t('common.archive')}
                          className="p-1.5 rounded-lg text-stone-500 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-stone-800"
                        >
                          <Archive className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === 'byCategory' && (
            <div className="space-y-2.5">
              {categoryAgg.map((cat) => {
                const expanded = expandedCategoryCode === cat.categoryCode;
                const catActivities = expanded
                  ? activityAgg.filter((a) => a.categoryCode === cat.categoryCode)
                  : [];

                return (
                  <div
                    key={cat.categoryCode}
                    className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCategoryCode(expanded ? null : cat.categoryCode)
                      }
                      className="w-full p-4 space-y-2 text-left"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <div
                            className="w-9 h-9 rounded-xl flex items-center justify-center bg-stone-100 dark:bg-stone-800"
                            style={{ color: cat.color }}
                          >
                            <CategoryIcon code={cat.categoryCode} className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="font-bold text-sm">
                              {t(cat.labelKey, cat.defaultLabel)}
                            </div>
                            <div className="text-xs text-stone-500">
                              {t('expenses.entriesCount', { count: cat.count })} · {cat.percentage}%
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-base font-extrabold">
                            {formatINR(cat.totalAmount)}
                          </span>
                          {expanded ? (
                            <ChevronDown className="w-4 h-4 text-stone-400" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-stone-400" />
                          )}
                        </div>
                      </div>
                      <div className="h-2 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${cat.percentage}%`, backgroundColor: cat.color }}
                        />
                      </div>
                    </button>

                    {expanded && (
                      <div className="px-4 pb-3 pt-2 border-t border-stone-100 dark:border-stone-800 bg-stone-100/60 dark:bg-stone-800/30 space-y-2">
                        {catActivities.map((act) => (
                          <div
                            key={act.key}
                            className="flex items-center justify-between text-xs py-1"
                          >
                            <span className="font-medium text-stone-700 dark:text-stone-300">
                              {act.displayName} ({t('expenses.entriesCount', { count: act.count })})
                            </span>
                            <span className="font-bold">{formatINR(act.totalAmount)}</span>
                          </div>
                        ))}
                        <div className="pt-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setFilters((f) => ({ ...f, categoryCode: cat.categoryCode }));
                              setViewMode('transactions');
                            }}
                            className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                          >
                            View {t(cat.labelKey, cat.defaultLabel)} entries →
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === 'byActivity' && (
            <div className="space-y-2.5">
              {activityAgg.map((act) => {
                const expanded = expandedActivityKey === act.key;
                const cat = categoriesByCode.get(act.categoryCode);
                return (
                  <div
                    key={act.key}
                    className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedActivityKey(expanded ? null : act.key)}
                      className="w-full p-4 flex items-center justify-between gap-3 text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center bg-stone-100 dark:bg-stone-800 shrink-0"
                          style={{ color: cat?.color ?? '#15803d' }}
                        >
                          <CategoryIcon code={act.categoryCode} className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-sm sm:text-base truncate">
                            {act.displayName}
                          </div>
                          <div className="text-xs text-stone-500">
                            {t(`categories.${act.categoryCode}`)} ·{' '}
                            {t('expenses.fieldsCount', { count: act.fieldCount })} ·{' '}
                            {t('expenses.entriesCount', { count: act.count })}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-base font-extrabold text-emerald-700 dark:text-emerald-400">
                          {formatINR(act.totalAmount)}
                        </span>
                        {expanded ? (
                          <ChevronDown className="w-4 h-4 text-stone-400" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-stone-400" />
                        )}
                      </div>
                    </button>

                    {expanded && (
                      <div className="px-4 pb-3 pt-1 border-t border-stone-100 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/30 space-y-1.5">
                        {act.fieldBreakdown.map((fb) => (
                          <div
                            key={fb.fieldId}
                            className="flex items-center justify-between text-xs py-1"
                          >
                            <span className="font-medium text-stone-700 dark:text-stone-300">
                              {fb.fieldName} ({t('expenses.entriesCount', { count: fb.count })})
                            </span>
                            <span className="font-bold">{formatINR(fb.totalAmount)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === 'byField' && (
            <div className="space-y-2.5">
              {fieldAgg.map((f) => (
                <div
                  key={f.fieldId}
                  className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 flex items-center justify-between"
                >
                  <div>
                    <div className="font-bold text-sm sm:text-base">{f.fieldName}</div>
                    <div className="text-xs text-stone-500">
                      {f.village} · {formatNumberIN(f.totalAcreage)} {t('common.ac')} ·{' '}
                      {t('expenses.entriesCount', { count: f.count })}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-extrabold text-base">{formatINR(f.totalAmount)}</div>
                    <div className="text-xs text-stone-500">{formatINR(f.costPerAcre)} /ac</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {viewMode === 'bySeason' && (
            <div className="space-y-2.5">
              {seasonAgg.map((s) => (
                <div
                  key={s.seasonId}
                  className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 flex items-center justify-between"
                >
                  <div>
                    <div className="font-bold text-sm sm:text-base">
                      {s.fieldName} · {s.seasonName}
                    </div>
                    <div className="text-xs text-stone-500">
                      {t(`status.${s.status}`)} · {t('expenses.entriesCount', { count: s.count })}
                    </div>
                  </div>
                  <div className="font-extrabold text-base">{formatINR(s.totalAmount)}</div>
                </div>
              ))}
            </div>
          )}

          {viewMode === 'byCrop' && (
            <div className="space-y-2.5">
              {cropAgg.map((c) => (
                <button
                  key={c.cropId}
                  type="button"
                  onClick={() => onOpenCrop(c.cropId)}
                  className="w-full text-left rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 flex items-center justify-between hover:border-emerald-500 transition"
                >
                  <div>
                    <div className="font-bold text-sm sm:text-base">
                      {c.fieldName} · {c.cropName}
                      {c.cropVariety ? ` (${c.cropVariety})` : ''}
                    </div>
                    <div className="text-xs text-stone-500">
                      {c.seasonName} · {formatNumberIN(c.cultivatedAcreage)} {t('common.ac')}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-extrabold text-base">{formatINR(c.totalAmount)}</div>
                    <div className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                      {formatINR(c.costPerAcre)} /ac
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
