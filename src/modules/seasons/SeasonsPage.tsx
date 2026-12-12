import { CalendarRange, ChevronRight, Edit2, Plus, Settings2, Sprout } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  createSeason,
  updateSeason,
  updateSeasonTemplateDates,
} from '../../db/repository';
import { useFarmData } from '../../db/useFarmData';
import { formatDateDisplay, formatINR, formatNumberIN } from '../../domain/formatters';
import type { Crop, Season, SeasonStatus, SeasonTemplateCode } from '../../domain/types';
import { seasonInputSchema } from '../../domain/validation';
import { EmptyState } from '../../shared/EmptyState';
import { ModalShell } from '../../shared/ModalShell';
import { StatusBadge } from '../../shared/StatusBadge';
import { CropFormModal } from '../crops/CropFormModal';

interface SeasonsPageProps {
  initialFieldFilter?: string;
  onOpenCrop: (cropId: string) => void;
}

function buildDefaultSeasonDates(
  startMonth: number,
  endMonth: number,
  year: number
): { startDate: string; endDate: string; yearLabel: string } {
  const endYear = endMonth < startMonth ? year + 1 : year;
  const lastDay = new Date(endYear, endMonth, 0).getDate();
  const startDate = `${year}-${String(startMonth).padStart(2, '0')}-01`;
  const endDate = `${endYear}-${String(endMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  const yearLabel =
    endYear > year ? `${year}-${String(endYear).slice(-2)}` : String(year);
  return { startDate, endDate, yearLabel };
}

export function SeasonsPage({ initialFieldFilter = 'all', onOpenCrop }: SeasonsPageProps) {
  const { t } = useTranslation();
  const { activeFields, activeSeasons, activeCrops, activeExpenses, seasonTemplates } =
    useFarmData();

  const [fieldFilter, setFieldFilter] = useState(initialFieldFilter);
  const [seasonModalOpen, setSeasonModalOpen] = useState(false);
  const [editingSeason, setEditingSeason] = useState<Season | null>(null);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);

  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [cropDefaultSeason, setCropDefaultSeason] = useState<Season | null>(null);
  const [editingCrop, setEditingCrop] = useState<Crop | null>(null);

  useEffect(() => {
    setFieldFilter(initialFieldFilter);
  }, [initialFieldFilter]);

  const fieldsById = useMemo(
    () => new Map(activeFields.map((f) => [f.id, f])),
    [activeFields]
  );

  const expensesByCrop = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of activeExpenses) {
      map.set(e.cropId, (map.get(e.cropId) ?? 0) + e.amountInr);
    }
    return map;
  }, [activeExpenses]);

  const expensesBySeason = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of activeExpenses) {
      map.set(e.seasonId, (map.get(e.seasonId) ?? 0) + e.amountInr);
    }
    return map;
  }, [activeExpenses]);

  const filteredSeasons = useMemo(() => {
    return activeSeasons
      .filter((s) => fieldFilter === 'all' || s.fieldId === fieldFilter)
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [activeSeasons, fieldFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('seasons.title')}</h1>
          <p className="text-sm text-stone-500 dark:text-stone-400">{t('seasons.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTemplateModalOpen(true)}
            className="min-h-[44px] px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-semibold flex items-center gap-1.5"
          >
            <Settings2 className="w-4 h-4" />
            <span>{t('seasons.configureDefaults')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingSeason(null);
              setSeasonModalOpen(true);
            }}
            className="min-h-[46px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>{t('seasons.addSeason')}</span>
          </button>
        </div>
      </div>

      {/* Field Filter Chips */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setFieldFilter('all')}
          className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap border ${
            fieldFilter === 'all'
              ? 'bg-emerald-700 text-white border-emerald-700'
              : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300'
          }`}
        >
          {t('common.all')} ({activeSeasons.length})
        </button>
        {activeFields.map((field) => (
          <button
            key={field.id}
            type="button"
            onClick={() => setFieldFilter(field.id)}
            className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap border ${
              fieldFilter === field.id
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300'
            }`}
          >
            {field.name}
          </button>
        ))}
      </div>

      {filteredSeasons.length === 0 ? (
        <EmptyState
          icon={<CalendarRange className="w-6 h-6" />}
          title={t('common.noData')}
          action={
            activeFields.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setEditingSeason(null);
                  setSeasonModalOpen(true);
                }}
                className="min-h-[46px] px-5 rounded-xl bg-emerald-700 text-white font-bold text-sm"
              >
                + {t('seasons.addSeason')}
              </button>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredSeasons.map((season) => {
            const field = fieldsById.get(season.fieldId);
            const seasonCrops = activeCrops.filter((c) => c.seasonId === season.id);
            const seasonTotal = expensesBySeason.get(season.id) ?? 0;

            return (
              <div
                key={season.id}
                className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300">
                        {field?.name ?? 'Field'}
                      </span>
                      <StatusBadge status={season.status} />
                    </div>
                    <h2 className="text-lg font-bold mt-1.5">{season.seasonName}</h2>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      {formatDateDisplay(season.startDate)} → {formatDateDisplay(season.endDate)}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 self-start sm:self-center">
                    <div className="text-left sm:text-right">
                      <div className="text-xs text-stone-500">{t('fields.totalSpent')}</div>
                      <div className="text-lg font-extrabold text-emerald-700 dark:text-emerald-400">
                        {formatINR(seasonTotal)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSeason(season);
                        setSeasonModalOpen(true);
                      }}
                      className="min-h-[42px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 text-sm font-semibold flex items-center gap-1"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Crops inside this Field-Season */}
                <div className="space-y-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                      {t('crops.title')} ({seasonCrops.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCrop(null);
                        setCropDefaultSeason(season);
                        setCropModalOpen(true);
                      }}
                      className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1 py-1 px-2 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('crops.addCrop')}</span>
                    </button>
                  </div>

                  {seasonCrops.length === 0 ? (
                    <p className="text-xs text-stone-500 italic py-2">{t('common.noData')}</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {seasonCrops.map((crop) => {
                        const spent = expensesByCrop.get(crop.id) ?? 0;
                        const perAcre =
                          crop.cultivatedAcreage > 0 ? spent / crop.cultivatedAcreage : 0;
                        return (
                          <div
                            key={crop.id}
                            className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 p-3.5 flex items-center justify-between gap-3"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenCrop(crop.id)}
                              className="flex-1 text-left min-w-0"
                            >
                              <div className="flex items-center gap-2">
                                <Sprout className="w-4 h-4 text-emerald-700 shrink-0" />
                                <span className="font-bold text-sm truncate">
                                  {crop.cropName}
                                  {crop.cropVariety ? ` · ${crop.cropVariety}` : ''}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 mt-1 text-xs text-stone-500 flex-wrap">
                                <span>
                                  {formatNumberIN(crop.cultivatedAcreage)} {t('common.ac')}
                                </span>
                                <span>·</span>
                                <span className="font-semibold text-stone-800 dark:text-stone-200">
                                  {formatINR(spent)}
                                </span>
                                <span>({formatINR(perAcre)}/ac)</span>
                              </div>
                              <div className="mt-1.5">
                                <StatusBadge status={crop.status} />
                              </div>
                            </button>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCrop(crop);
                                  setCropDefaultSeason(season);
                                  setCropModalOpen(true);
                                }}
                                aria-label={t('crops.editCrop')}
                                className="p-2 rounded-lg text-stone-500 hover:bg-stone-200 dark:hover:bg-stone-700"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenCrop(crop.id)}
                                aria-label={t('common.view')}
                                className="p-2 rounded-lg text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-950"
                              >
                                <ChevronRight className="w-5 h-5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <SeasonFormModal
        open={seasonModalOpen}
        onClose={() => setSeasonModalOpen(false)}
        editing={editingSeason}
        defaultFieldId={fieldFilter !== 'all' ? fieldFilter : activeFields[0]?.id ?? ''}
      />

      <SeasonTemplatesModal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        templates={seasonTemplates}
      />

      <CropFormModal
        open={cropModalOpen}
        onClose={() => setCropModalOpen(false)}
        editing={editingCrop}
        defaultSeason={cropDefaultSeason}
      />
    </div>
  );
}

function SeasonFormModal({
  open,
  onClose,
  editing,
  defaultFieldId,
}: {
  open: boolean;
  onClose: () => void;
  editing: Season | null;
  defaultFieldId: string;
}) {
  const { t } = useTranslation();
  const { activeFields, seasonTemplates } = useFarmData();

  const [fieldId, setFieldId] = useState(defaultFieldId);
  const [templateCode, setTemplateCode] = useState<SeasonTemplateCode>('tolakari');
  const [calendarYear, setCalendarYear] = useState(new Date().getFullYear());
  const [yearLabel, setYearLabel] = useState(String(new Date().getFullYear()));
  const [seasonName, setSeasonName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [status, setStatus] = useState<SeasonStatus>('active');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  function applyTemplate(code: SeasonTemplateCode, year: number) {
    if (code === 'custom') {
      setYearLabel(String(year));
      return;
    }
    const tpl = seasonTemplates.find((tp) => tp.code === code);
    if (!tpl) return;
    const dates = buildDefaultSeasonDates(tpl.defaultStartMonth, tpl.defaultEndMonth, year);
    setStartDate(dates.startDate);
    setEndDate(dates.endDate);
    setYearLabel(dates.yearLabel);
    const shortName =
      code === 'tolakari' ? 'Tolakari' : code === 'dalava' ? 'Dalava' : 'Summer Crop';
    setSeasonName(`${shortName} ${dates.yearLabel}`);
  }

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editing) {
      setFieldId(editing.fieldId);
      setTemplateCode(editing.templateCode);
      setCalendarYear(editing.calendarYear);
      setYearLabel(editing.yearLabel);
      setSeasonName(editing.seasonName);
      setStartDate(editing.startDate);
      setEndDate(editing.endDate);
      setStatus(editing.status);
      setNotes(editing.notes ?? '');
    } else {
      const y = new Date().getFullYear();
      setFieldId(defaultFieldId);
      setTemplateCode('tolakari');
      setCalendarYear(y);
      setStatus('active');
      setNotes('');
      applyTemplate('tolakari', y);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing?.id, defaultFieldId]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    const parsed = seasonInputSchema.safeParse({
      fieldId,
      templateCode,
      seasonName,
      calendarYear,
      yearLabel,
      startDate,
      endDate,
      status,
      notes,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        next[String(issue.path[0] ?? 'form')] = t(issue.message);
      }
      setErrors(next);
      return;
    }

    if (editing) {
      await updateSeason(editing.id, parsed.data);
    } else {
      await createSeason(parsed.data);
    }
    onClose();
  }

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={editing ? t('seasons.editSeason') : t('seasons.addSeason')}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-semibold mb-1">{t('seasons.field')} *</label>
          <select
            value={fieldId}
            onChange={(e) => setFieldId(e.target.value)}
            className="w-full min-h-[48px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
          >
            {activeFields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.totalAcreage} ac)
              </option>
            ))}
          </select>
          {errors.fieldId && <p className="text-xs text-red-600 mt-1">{errors.fieldId}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-semibold mb-1">{t('seasons.template')} *</label>
            <select
              value={templateCode}
              onChange={(e) => {
                const code = e.target.value as SeasonTemplateCode;
                setTemplateCode(code);
                if (!editing) applyTemplate(code, calendarYear);
              }}
              className="w-full min-h-[48px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
            >
              <option value="tolakari">{t('seasons.templates.tolakari')}</option>
              <option value="dalava">{t('seasons.templates.dalava')}</option>
              <option value="summer">{t('seasons.templates.summer')}</option>
              <option value="custom">{t('seasons.templates.custom')}</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1">{t('seasons.calendarYear')} *</label>
            <input
              type="number"
              value={calendarYear}
              onChange={(e) => {
                const y = Number(e.target.value) || new Date().getFullYear();
                setCalendarYear(y);
                if (!editing) applyTemplate(templateCode, y);
              }}
              className="w-full min-h-[48px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-semibold mb-1">{t('seasons.seasonName')} *</label>
            <input
              type="text"
              value={seasonName}
              onChange={(e) => setSeasonName(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
            {errors.seasonName && <p className="text-xs text-red-600 mt-1">{errors.seasonName}</p>}
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1">{t('seasons.yearLabel')}</label>
            <input
              type="text"
              value={yearLabel}
              onChange={(e) => setYearLabel(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-semibold mb-1">{t('seasons.startDate')} *</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1">{t('seasons.endDate')} *</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
            {errors.endDate && <p className="text-xs text-red-600 mt-1">{errors.endDate}</p>}
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold mb-1">{t('seasons.status')}</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as SeasonStatus)}
            className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
          >
            <option value="planned">{t('status.planned')}</option>
            <option value="active">{t('status.active')}</option>
            <option value="completed">{t('status.completed')}</option>
          </select>
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[48px] rounded-xl border border-stone-300 dark:border-stone-700 font-semibold"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            className="flex-[2] min-h-[48px] rounded-xl bg-emerald-700 text-white font-bold"
          >
            {t('common.save')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function SeasonTemplatesModal({
  open,
  onClose,
  templates,
}: {
  open: boolean;
  onClose: () => void;
  templates: ReturnType<typeof useFarmData>['seasonTemplates'];
}) {
  const { t } = useTranslation();

  return (
    <ModalShell open={open} onClose={onClose} title={t('seasons.configureDefaults')}>
      <div className="space-y-3">
        {templates.map((tpl) => (
          <div
            key={tpl.id}
            className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2"
          >
            <div className="font-bold text-sm">{t(tpl.nameKey, tpl.defaultLabel)}</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-stone-500 block mb-1">Start Month</label>
                <select
                  value={tpl.defaultStartMonth}
                  onChange={(e) =>
                    void updateSeasonTemplateDates({
                      ...tpl,
                      defaultStartMonth: Number(e.target.value),
                    })
                  }
                  className="w-full min-h-[42px] px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
                >
                  {MONTHS.map((m, idx) => (
                    <option key={m} value={idx + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-stone-500 block mb-1">End Month</label>
                <select
                  value={tpl.defaultEndMonth}
                  onChange={(e) =>
                    void updateSeasonTemplateDates({
                      ...tpl,
                      defaultEndMonth: Number(e.target.value),
                    })
                  }
                  className="w-full min-h-[42px] px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
                >
                  {MONTHS.map((m, idx) => (
                    <option key={m} value={idx + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[46px] rounded-xl bg-emerald-700 text-white font-bold"
        >
          Done
        </button>
      </div>
    </ModalShell>
  );
}
