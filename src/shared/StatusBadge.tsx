import { useTranslation } from 'react-i18next';
import type { CropStatus, SeasonStatus } from '../domain/types';

type BadgeStatus = CropStatus | SeasonStatus | 'archived';

const STYLES: Record<BadgeStatus, string> = {
  planned: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  active: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  in_progress: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  harvested: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200',
  completed: 'bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-200',
  archived: 'bg-stone-200 text-stone-600 dark:bg-stone-800 dark:text-stone-400',
};

export function StatusBadge({ status }: { status: BadgeStatus }) {
  const { t } = useTranslation();
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${STYLES[status]}`}
    >
      {t(`status.${status}`)}
    </span>
  );
}
