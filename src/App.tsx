import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutShell, type NavSection } from './app/LayoutShell';
import { initializeDatabase } from './db/repository';
import { useFarmData } from './db/useFarmData';
import type { Expense } from './domain/types';
import { CropDetailView } from './modules/crops/CropDetailView';
import { DashboardPage } from './modules/dashboard/DashboardPage';
import { ExpensesPage } from './modules/expenses/ExpensesPage';
import { QuickExpenseModal } from './modules/expenses/QuickExpenseModal';
import { FieldsPage } from './modules/fields/FieldsPage';
import { LabourPage } from './modules/labour/LabourPage';
import { ReportsPage } from './modules/reports/ReportsPage';
import { SeasonsPage } from './modules/seasons/SeasonsPage';
import { SettingsPage } from './modules/settings/SettingsPage';

export function App() {
  const { t, i18n } = useTranslation();
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);

  const [section, setSection] = useState<NavSection>('dashboard');
  const [selectedCropId, setSelectedCropId] = useState<string | null>(null);
  const [seasonFieldFilter, setSeasonFieldFilter] = useState<string>('all');

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expenseDefaultCropId, setExpenseDefaultCropId] = useState<string | undefined>(undefined);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  const { pendingOutboxCount, settings } = useFarmData();

  useEffect(() => {
    initializeDatabase()
      .then(() => setReady(true))
      .catch((err) => {
        setInitError(err instanceof Error ? err.message : 'Database initialization error');
      });
  }, []);

  useEffect(() => {
    if (!settings) return;
    if (settings.language && i18n.language !== settings.language) {
      void i18n.changeLanguage(settings.language);
    }
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings, i18n]);

  function openQuickExpense(cropId?: string) {
    setEditingExpense(null);
    setExpenseDefaultCropId(cropId);
    setExpenseModalOpen(true);
  }

  function openEditExpense(expense: Expense) {
    setEditingExpense(expense);
    setExpenseDefaultCropId(expense.cropId);
    setExpenseModalOpen(true);
  }

  function handleNavigate(next: NavSection) {
    setSelectedCropId(null);
    if (next === 'seasons') {
      setSeasonFieldFilter('all');
    }
    setSection(next);
  }

  if (initError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-stone-50 text-red-700">
        <div className="max-w-md p-6 rounded-2xl bg-white border border-red-200 shadow">
          <h1 className="font-bold text-lg">Failed to initialize Mana Polam</h1>
          <p className="text-sm mt-2">{initError}</p>
        </div>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 text-emerald-800 font-semibold">
        {t('common.loading')}
      </div>
    );
  }

  return (
    <LayoutShell
      activeSection={section}
      onNavigate={handleNavigate}
      onQuickAddExpense={() => openQuickExpense(selectedCropId ?? undefined)}
      pendingSyncCount={pendingOutboxCount}
      farmName={settings?.farmName ?? t('app.name')}
    >
      {selectedCropId ? (
        <CropDetailView
          cropId={selectedCropId}
          onBack={() => setSelectedCropId(null)}
          onAddCropExpense={(cid) => openQuickExpense(cid)}
        />
      ) : (
        <>
          {section === 'dashboard' && (
            <DashboardPage
              onOpenCrop={(cid) => setSelectedCropId(cid)}
              onAddExpense={() => openQuickExpense()}
            />
          )}
          {section === 'fields' && (
            <FieldsPage
              onSelectFieldSeasons={(fieldId) => {
                setSeasonFieldFilter(fieldId);
                setSection('seasons');
              }}
            />
          )}
          {section === 'seasons' && (
            <SeasonsPage
              initialFieldFilter={seasonFieldFilter}
              onOpenCrop={(cid) => setSelectedCropId(cid)}
            />
          )}
          {section === 'expenses' && (
            <ExpensesPage
              onAddExpense={() => openQuickExpense()}
              onEditExpense={openEditExpense}
              onOpenCrop={(cid) => setSelectedCropId(cid)}
            />
          )}
          {section === 'labour' && <LabourPage />}
          {section === 'reports' && <ReportsPage />}
          {section === 'settings' && <SettingsPage />}
        </>
      )}

      <QuickExpenseModal
        open={expenseModalOpen}
        onClose={() => {
          setExpenseModalOpen(false);
          setEditingExpense(null);
        }}
        defaultCropId={expenseDefaultCropId}
        editingExpense={editingExpense}
      />
    </LayoutShell>
  );
}

export default App;
