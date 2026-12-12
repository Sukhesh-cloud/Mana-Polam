import { FileBarChart2, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function FutureModulePage({ module }: { module: 'labour' | 'reports' }) {
  const { t } = useTranslation();
  const isLabour = module === 'labour';

  return (
    <div className="max-w-xl mx-auto mt-6 p-6 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-center space-y-3">
      <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
        {isLabour ? <Users className="w-7 h-7" /> : <FileBarChart2 className="w-7 h-7" />}
      </div>
      <h1 className="text-xl font-bold">
        {isLabour ? t('nav.labour') : t('nav.reports')}
      </h1>
      <p className="text-sm text-stone-600 dark:text-stone-400">
        {isLabour ? t('common.comingPhase2') : t('common.comingPhase3')}
      </p>
      <p className="text-xs text-stone-500">
        {isLabour
          ? 'In the meantime, you can record Labour expenses by activity (e.g. Transplantation, Weeding) via Add Expense and view automatic totals in Expenses → By Activity.'
          : 'You can currently view Crop, Field, Season, Category, and Activity financial summaries in Dashboard and Expenses, or export a JSON backup in Settings.'}
      </p>
    </div>
  );
}
