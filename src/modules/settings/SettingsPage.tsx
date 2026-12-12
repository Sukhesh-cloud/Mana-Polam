import {
  CheckCircle2,
  Database,
  Download,
  Globe,
  Moon,
  RefreshCw,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  clearAllUserData,
  exportBackupJSON,
  markOutboxSynced,
  resetToSampleData,
  restoreBackupJSON,
  updateAppSettings,
  type BackupSnapshot,
} from '../../db/repository';
import { useFarmData } from '../../db/useFarmData';
import type { LanguageCode, ThemeMode } from '../../domain/types';

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const { settings, pendingOutboxCount } = useFarmData();

  const [farmName, setFarmName] = useState('Mana Polam');
  const [farmerName, setFarmerName] = useState('Farmer');
  const [message, setMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (settings) {
      setFarmName(settings.farmName);
      setFarmerName(settings.farmerName);
    }
  }, [settings]);

  function notify(msg: string) {
    setMessage(msg);
    setTimeout(() => setMessage(null), 4000);
  }

  async function handleLanguageChange(lang: LanguageCode) {
    await i18n.changeLanguage(lang);
    await updateAppSettings({ language: lang });
  }

  async function handleThemeChange(theme: ThemeMode) {
    await updateAppSettings({ theme });
  }

  async function handleSaveProfile() {
    await updateAppSettings({
      farmName: farmName.trim() || 'Mana Polam',
      farmerName: farmerName.trim() || 'Farmer',
    });
    notify('Saved');
  }

  async function handleExportBackup() {
    const snapshot = await exportBackupJSON();
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mana-polam-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify(t('settings.backupSuccess'));
  }

  async function handleImportFile(file: File) {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupSnapshot;
      await restoreBackupJSON(parsed);
      notify(t('settings.restoreSuccess'));
    } catch {
      notify(t('errors.invalidBackupFile'));
    }
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <h1 className="text-2xl font-bold">{t('settings.title')}</h1>

      {message && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {/* Farm Profile */}
      <section className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-3">
        <h2 className="font-bold text-base">{t('settings.farmProfile')}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-stone-500 mb-1">
              {t('settings.farmName')}
            </label>
            <input
              type="text"
              value={farmName}
              onChange={(e) => setFarmName(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-500 mb-1">
              {t('settings.farmerName')}
            </label>
            <input
              type="text"
              value={farmerName}
              onChange={(e) => setFarmerName(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={handleSaveProfile}
          className="min-h-[42px] px-4 rounded-xl bg-emerald-700 text-white text-sm font-bold"
        >
          {t('common.save')}
        </button>
      </section>

      {/* Language & Theme */}
      <section className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-4">
        <div>
          <h2 className="font-bold text-base flex items-center gap-2">
            <Globe className="w-4 h-4 text-emerald-700" />
            <span>{t('settings.language')}</span>
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">{t('settings.languageNote')}</p>
          <div className="grid grid-cols-2 gap-3 mt-3">
            <button
              type="button"
              onClick={() => handleLanguageChange('en')}
              className={`min-h-[46px] rounded-xl border font-bold text-sm ${
                (settings?.language ?? 'en') === 'en'
                  ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200'
                  : 'border-stone-200 dark:border-stone-700'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => handleLanguageChange('te')}
              className={`min-h-[46px] rounded-xl border font-bold text-sm ${
                settings?.language === 'te'
                  ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200'
                  : 'border-stone-200 dark:border-stone-700'
              }`}
            >
              తెలుగు (Telugu)
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-stone-100 dark:border-stone-800">
          <h2 className="font-bold text-base mb-3">{t('settings.theme')}</h2>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleThemeChange('light')}
              className={`min-h-[46px] px-3 rounded-xl border font-semibold text-sm flex items-center justify-center gap-2 ${
                (settings?.theme ?? 'light') === 'light'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                  : 'border-stone-200 dark:border-stone-700'
              }`}
            >
              <Sun className="w-4 h-4" />
              <span>{t('settings.lightTheme')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleThemeChange('dark')}
              className={`min-h-[46px] px-3 rounded-xl border font-semibold text-sm flex items-center justify-center gap-2 ${
                settings?.theme === 'dark'
                  ? 'border-emerald-600 bg-emerald-950 text-emerald-100'
                  : 'border-stone-200 dark:border-stone-700'
              }`}
            >
              <Moon className="w-4 h-4" />
              <span>{t('settings.darkTheme')}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Offline & Sync Status */}
      <section className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-3">
        <h2 className="font-bold text-base">{t('settings.syncStatus')}</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          {pendingOutboxCount > 0
            ? t('app.pendingSync', { count: pendingOutboxCount })
            : t('app.allSynced')}
          {settings?.lastSyncedAt
            ? ` · Last synced: ${new Date(settings.lastSyncedAt).toLocaleString()}`
            : ''}
        </p>
        {pendingOutboxCount > 0 && (
          <button
            type="button"
            onClick={async () => {
              const count = await markOutboxSynced();
              notify(`Marked ${count} queued entries synced.`);
            }}
            className="min-h-[44px] px-4 rounded-xl border border-stone-300 dark:border-stone-700 text-sm font-semibold inline-flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{t('settings.syncNow')}</span>
          </button>
        )}
      </section>

      {/* Backup & Restore */}
      <section className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-3">
        <h2 className="font-bold text-base">{t('settings.backupRestore')}</h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportBackup}
            className="min-h-[46px] px-4 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 font-bold text-sm flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span>{t('settings.exportBackup')}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[46px] px-4 rounded-xl border border-stone-300 dark:border-stone-700 font-bold text-sm flex items-center gap-2"
          >
            <Upload className="w-4 h-4" />
            <span>{t('settings.importBackup')}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImportFile(file);
              e.target.value = '';
            }}
          />
        </div>
      </section>

      {/* Sample Data / Start Fresh */}
      <section className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-3">
        <h2 className="font-bold text-base">{t('settings.sampleData')}</h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={async () => {
              await resetToSampleData();
              notify(t('settings.sampleLoaded'));
            }}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 font-semibold text-sm flex items-center gap-2"
          >
            <Database className="w-4 h-4" />
            <span>{t('settings.resetSample')}</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              if (window.confirm('Clear all sample/farm data so you can enter your own fields?')) {
                await clearAllUserData();
                notify(t('settings.dataCleared'));
              }
            }}
            className="min-h-[44px] px-4 rounded-xl border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 font-semibold text-sm flex items-center gap-2"
          >
            <Trash2 className="w-4 h-4" />
            <span>{t('settings.clearAll')}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
