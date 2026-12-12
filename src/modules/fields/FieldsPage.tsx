import { Archive, Edit2, MapPin, Plus, Sprout } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { archiveField, createField, updateField } from '../../db/repository';
import { useFarmData } from '../../db/useFarmData';
import { aggregateByField } from '../../domain/aggregations';
import { formatINR, formatNumberIN } from '../../domain/formatters';
import type { Field } from '../../domain/types';
import { fieldInputSchema } from '../../domain/validation';
import { EmptyState } from '../../shared/EmptyState';
import { ModalShell } from '../../shared/ModalShell';
import { StatusBadge } from '../../shared/StatusBadge';

interface FieldsPageProps {
  onSelectFieldSeasons: (fieldId: string) => void;
}

export function FieldsPage({ onSelectFieldSeasons }: FieldsPageProps) {
  const { t } = useTranslation();
  const { fields, activeFields, seasons, crops, activeExpenses } = useFarmData();

  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Field | null>(null);

  const visibleFields = showArchived ? fields : activeFields;

  const fieldStats = useMemo(() => {
    const agg = aggregateByField(activeExpenses, fields, crops);
    return new Map(agg.map((a) => [a.fieldId, a]));
  }, [activeExpenses, fields, crops]);

  const seasonCountByField = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of seasons) {
      if (!s.archivedAt) {
        map.set(s.fieldId, (map.get(s.fieldId) ?? 0) + 1);
      }
    }
    return map;
  }, [seasons]);

  function openCreate() {
    setEditing(null);
    setModalOpen(true);
  }

  function openEdit(field: Field) {
    setEditing(field);
    setModalOpen(true);
  }

  async function handleArchive(field: Field) {
    if (window.confirm(t('common.confirmArchive'))) {
      await archiveField(field.id);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
            {t('fields.title')}
          </h1>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            {activeFields.length} {t('nav.fields').toLowerCase()} ·{' '}
            {formatNumberIN(activeFields.reduce((s, f) => s + f.totalAcreage, 0))}{' '}
            {t('common.acres')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded accent-emerald-700"
            />
            {t('fields.showArchived')}
          </label>
          <button
            type="button"
            onClick={openCreate}
            className="min-h-[46px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm flex items-center gap-2 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>{t('fields.addField')}</span>
          </button>
        </div>
      </div>

      {visibleFields.length === 0 ? (
        <EmptyState
          icon={<MapPin className="w-6 h-6" />}
          title={t('common.noData')}
          action={
            <button
              type="button"
              onClick={openCreate}
              className="min-h-[46px] px-5 rounded-xl bg-emerald-700 text-white font-bold text-sm"
            >
              + {t('fields.addField')}
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleFields.map((field) => {
            const stats = fieldStats.get(field.id);
            const seasonsCount = seasonCountByField.get(field.id) ?? 0;

            return (
              <div
                key={field.id}
                className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block text-[11px] font-bold tracking-wide uppercase px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                        {field.fieldCode}
                      </span>
                      <h2 className="text-lg font-bold mt-1">{field.name}</h2>
                      <p className="text-sm text-stone-500 dark:text-stone-400">
                        {field.village}
                        {field.surveyNumber ? ` · Survey #${field.surveyNumber}` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-extrabold text-emerald-700 dark:text-emerald-400">
                        {formatNumberIN(field.totalAcreage)} {t('common.ac')}
                      </div>
                      {field.archivedAt && <StatusBadge status="archived" />}
                    </div>
                  </div>

                  {field.notes && (
                    <p className="text-xs text-stone-600 dark:text-stone-400 mt-2.5 bg-stone-50 dark:bg-stone-800/60 p-2.5 rounded-xl">
                      {field.notes}
                    </p>
                  )}

                  <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-stone-100 dark:border-stone-800 text-center">
                    <div>
                      <div className="text-[11px] text-stone-500">{t('nav.seasons')}</div>
                      <div className="font-bold text-sm">{seasonsCount}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-stone-500">{t('fields.totalSpent')}</div>
                      <div className="font-bold text-sm">
                        {formatINR(stats?.totalAmount ?? 0)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-stone-500">{t('fields.costPerAcre')}</div>
                      <div className="font-bold text-sm">
                        {formatINR(stats?.costPerAcre ?? 0)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onSelectFieldSeasons(field.id)}
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-semibold text-sm flex items-center justify-center gap-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
                  >
                    <Sprout className="w-4 h-4" />
                    <span>{t('nav.seasons')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(field)}
                    className="min-h-[44px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 font-semibold text-sm flex items-center gap-1.5 hover:bg-stone-100 dark:hover:bg-stone-800"
                  >
                    <Edit2 className="w-4 h-4" />
                    <span>{t('common.edit')}</span>
                  </button>
                  {!field.archivedAt && (
                    <button
                      type="button"
                      onClick={() => handleArchive(field)}
                      aria-label={t('common.archive')}
                      title={t('common.archive')}
                      className="min-h-[44px] px-3 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-500 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-stone-800"
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <FieldFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editing={editing}
        suggestedCode={`FLD-${String(fields.length + 1).padStart(3, '0')}`}
      />
    </div>
  );
}

function FieldFormModal({
  open,
  onClose,
  editing,
  suggestedCode,
}: {
  open: boolean;
  onClose: () => void;
  editing: Field | null;
  suggestedCode: string;
}) {
  const { t } = useTranslation();
  const [fieldCode, setFieldCode] = useState(suggestedCode);
  const [name, setName] = useState('');
  const [village, setVillage] = useState('');
  const [totalAcreage, setTotalAcreage] = useState('');
  const [surveyNumber, setSurveyNumber] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Sync values whenever modal opens
  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editing) {
      setFieldCode(editing.fieldCode);
      setName(editing.name);
      setVillage(editing.village);
      setTotalAcreage(String(editing.totalAcreage));
      setSurveyNumber(editing.surveyNumber ?? '');
      setLatitude(editing.latitude !== undefined ? String(editing.latitude) : '');
      setLongitude(editing.longitude !== undefined ? String(editing.longitude) : '');
      setNotes(editing.notes ?? '');
    } else {
      setFieldCode(suggestedCode);
      setName('');
      setVillage('');
      setTotalAcreage('');
      setSurveyNumber('');
      setLatitude('');
      setLongitude('');
      setNotes('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing?.id, suggestedCode]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    const parsed = fieldInputSchema.safeParse({
      fieldCode,
      name,
      village,
      totalAcreage,
      surveyNumber,
      latitude: latitude.trim() === '' ? undefined : latitude,
      longitude: longitude.trim() === '' ? undefined : longitude,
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

    try {
      setSaving(true);
      if (editing) {
        await updateField(editing.id, parsed.data);
      } else {
        await createField(parsed.data);
      }
      onClose();
    } catch (err) {
      setErrors({ form: err instanceof Error ? t(err.message) : 'Error saving field' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={editing ? t('fields.editField') : t('fields.addField')}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errors.form && (
          <div className="p-3 rounded-xl bg-red-50 text-red-700 text-sm">{errors.form}</div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-semibold mb-1">{t('fields.fieldCode')} *</label>
            <input
              type="text"
              value={fieldCode}
              onChange={(e) => setFieldCode(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
            {errors.fieldCode && <p className="text-xs text-red-600 mt-1">{errors.fieldCode}</p>}
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1">{t('fields.totalAcreage')} *</label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={totalAcreage}
              onChange={(e) => setTotalAcreage(e.target.value)}
              placeholder="e.g. 4.5"
              className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
            {errors.totalAcreage && (
              <p className="text-xs text-red-600 mt-1">{errors.totalAcreage}</p>
            )}
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold mb-1">{t('fields.fieldName')} *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. East Field"
            className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
          />
          {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-semibold mb-1">{t('fields.village')} *</label>
            <input
              type="text"
              value={village}
              onChange={(e) => setVillage(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
            {errors.village && <p className="text-xs text-red-600 mt-1">{errors.village}</p>}
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1">{t('fields.surveyNumber')}</label>
            <input
              type="text"
              value={surveyNumber}
              onChange={(e) => setSurveyNumber(e.target.value)}
              placeholder={t('common.optional')}
              className="w-full min-h-[46px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-500 mb-1">
                {t('fields.latitude')}
              </label>
              <input
                type="number"
                step="0.000001"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                placeholder="16.3382"
                className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-500 mb-1">
                {t('fields.longitude')}
              </label>
              <input
                type="number"
                step="0.000001"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                placeholder="80.5012"
                className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
              />
            </div>
          </div>
          {typeof navigator !== 'undefined' && 'geolocation' in navigator && (
            <button
              type="button"
              onClick={() => {
                navigator.geolocation.getCurrentPosition(
                  (pos) => {
                    setLatitude(pos.coords.latitude.toFixed(6));
                    setLongitude(pos.coords.longitude.toFixed(6));
                  },
                  () => {
                    setErrors((prev) => ({
                      ...prev,
                      form: 'Unable to read phone GPS location. Please enter manually or allow location access.',
                    }));
                  }
                );
              }}
              className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>{t('weather.useCurrentGps')}</span>
            </button>
          )}
        </div>

        <div>
          <label className="block text-sm font-semibold mb-1">{t('fields.notes')}</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
          />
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
            disabled={saving}
            className="flex-[2] min-h-[48px] rounded-xl bg-emerald-700 text-white font-bold"
          >
            {t('common.save')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
