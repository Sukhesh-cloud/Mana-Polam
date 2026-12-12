import {
  CalendarRange,
  FileBarChart2,
  Home,
  IndianRupee,
  MapPin,
  Menu,
  Plus,
  Settings as SettingsIcon,
  Sprout,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export type NavSection =
  | 'dashboard'
  | 'fields'
  | 'seasons'
  | 'expenses'
  | 'labour'
  | 'reports'
  | 'settings';

interface LayoutShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onQuickAddExpense: () => void;
  pendingSyncCount: number;
  farmName: string;
  children: ReactNode;
}

export function LayoutShell({
  activeSection,
  onNavigate,
  onQuickAddExpense,
  pendingSyncCount,
  farmName,
  children,
}: LayoutShellProps) {
  const { t } = useTranslation();
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const allNavItems: { id: NavSection; label: string; icon: ReactNode }[] = [
    { id: 'dashboard', label: t('nav.dashboard'), icon: <Home className="w-5 h-5" /> },
    { id: 'fields', label: t('nav.fields'), icon: <MapPin className="w-5 h-5" /> },
    { id: 'seasons', label: t('nav.seasons'), icon: <CalendarRange className="w-5 h-5" /> },
    { id: 'expenses', label: t('nav.expenses'), icon: <IndianRupee className="w-5 h-5" /> },
    { id: 'labour', label: t('nav.labour'), icon: <Users className="w-5 h-5" /> },
    { id: 'reports', label: t('nav.reports'), icon: <FileBarChart2 className="w-5 h-5" /> },
    { id: 'settings', label: t('nav.settings'), icon: <SettingsIcon className="w-5 h-5" /> },
  ];

  const handleMobileNav = (section: NavSection) => {
    setMoreOpen(false);
    onNavigate(section);
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#e7ece3] dark:bg-stone-950 text-stone-900 dark:text-stone-100">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white dark:bg-stone-900 border-r border-stone-300/70 dark:border-stone-800 z-30">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="w-full px-5 py-5 border-b border-stone-200 dark:border-stone-800 flex items-center gap-3 text-left hover:bg-stone-200/40 dark:hover:bg-stone-800/50 transition cursor-pointer"
          title={t('nav.dashboard')}
        >
          <div className="w-10 h-10 rounded-xl bg-emerald-700 text-amber-300 flex items-center justify-center shadow-sm shrink-0">
            <Sprout className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-base leading-tight truncate">{farmName}</div>
            <div className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
              {t('app.teluguSubtitle')}
            </div>
          </div>
        </button>

        <div className="p-3">
          <button
            type="button"
            onClick={onQuickAddExpense}
            className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold shadow-md shadow-emerald-700/20 transition"
          >
            <Plus className="w-5 h-5" />
            <span>{t('nav.addExpense')}</span>
          </button>
        </div>

        <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
          {allNavItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold transition ${
                  active
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                    : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-stone-200 dark:border-stone-800 text-xs text-stone-500 dark:text-stone-400 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            {isOnline ? (
              <Wifi className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-amber-600" />
            )}
            {isOnline ? t('app.online') : t('app.offline')}
          </span>
          <span>
            {pendingSyncCount > 0
              ? t('app.pendingSync', { count: pendingSyncCount })
              : t('app.allSynced')}
          </span>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen">
        {/* Mobile Header */}
        <header className="sticky top-0 z-20 md:hidden bg-emerald-800 text-white px-4 py-3 flex items-center justify-between shadow-sm">
          <button
            type="button"
            onClick={() => handleMobileNav('dashboard')}
            className="flex items-center gap-2.5 min-w-0 text-left active:opacity-80"
            title={t('nav.dashboard')}
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-700 border border-emerald-600 text-amber-300 flex items-center justify-center shrink-0">
              <Sprout className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-base leading-tight truncate">
                {farmName}{' '}
                <span className="text-amber-300 font-semibold text-sm">
                  ({t('app.teluguSubtitle')})
                </span>
              </h1>
              <p className="text-[11px] text-emerald-100/90 flex items-center gap-1.5">
                {isOnline ? (
                  <Wifi className="w-3 h-3" />
                ) : (
                  <WifiOff className="w-3 h-3 text-amber-300" />
                )}
                <span>
                  {isOnline ? t('app.online') : t('app.offline')} ·{' '}
                  {pendingSyncCount > 0
                    ? t('app.pendingSync', { count: pendingSyncCount })
                    : t('app.allSynced')}
                </span>
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onQuickAddExpense}
            className="px-3 py-2 rounded-xl bg-amber-400 text-stone-950 font-bold text-xs flex items-center gap-1 shadow-sm active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>{t('nav.addExpense')}</span>
          </button>
        </header>

        <main className="flex-1 px-4 py-4 md:px-8 md:py-6 pb-24 md:pb-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <div className="grid grid-cols-5 items-center px-1 pt-1.5">
          <MobileTab
            active={activeSection === 'dashboard'}
            icon={<Home className="w-5 h-5" />}
            label={t('nav.dashboard')}
            onClick={() => handleMobileNav('dashboard')}
          />
          <MobileTab
            active={activeSection === 'fields'}
            icon={<MapPin className="w-5 h-5" />}
            label={t('nav.fields')}
            onClick={() => handleMobileNav('fields')}
          />
          <div className="flex justify-center -mt-5">
            <button
              type="button"
              onClick={onQuickAddExpense}
              aria-label={t('nav.addExpense')}
              className="w-14 h-14 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white shadow-lg shadow-emerald-700/35 flex items-center justify-center border-4 border-[#e7ece3] dark:border-stone-950"
            >
              <Plus className="w-7 h-7" />
            </button>
          </div>
          <MobileTab
            active={activeSection === 'expenses'}
            icon={<IndianRupee className="w-5 h-5" />}
            label={t('nav.expenses')}
            onClick={() => handleMobileNav('expenses')}
          />
          <MobileTab
            active={['seasons', 'labour', 'reports', 'settings'].includes(activeSection)}
            icon={<Menu className="w-5 h-5" />}
            label={t('nav.more')}
            onClick={() => setMoreOpen(true)}
          />
        </div>
      </nav>

      {/* Mobile "More" Menu Drawer */}
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/50 flex items-end"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full bg-white dark:bg-stone-900 rounded-t-3xl p-5 pb-safe space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">{t('nav.more')}</h2>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="p-2 rounded-xl bg-stone-100 dark:bg-stone-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {(['seasons', 'labour', 'reports', 'settings'] as NavSection[]).map((id) => {
                const item = allNavItems.find((n) => n.id === id)!;
                const active = activeSection === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleMobileNav(id)}
                    className={`flex items-center gap-3 p-4 rounded-2xl border text-left font-semibold min-h-[58px] ${
                      active
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200'
                        : 'border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-800/50'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MobileTab({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center justify-center py-1.5 rounded-xl min-h-[48px] text-[11px] font-semibold transition ${
        active
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-stone-500 dark:text-stone-400'
      }`}
    >
      {icon}
      <span className="mt-0.5 truncate max-w-[64px]">{label}</span>
    </button>
  );
}
