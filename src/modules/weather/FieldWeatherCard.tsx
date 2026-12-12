import { AlertTriangle, CloudRain, Droplets, RefreshCw, Thermometer, Wind } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchFieldWeather, type FieldWeatherForecast } from './weatherService';

interface FieldWeatherCardProps {
  latitude?: number;
  longitude?: number;
}

export function FieldWeatherCard({ latitude, longitude }: FieldWeatherCardProps) {
  const { t } = useTranslation();
  const [forecast, setForecast] = useState<FieldWeatherForecast | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasGps =
    latitude !== undefined &&
    longitude !== undefined &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  const loadWeather = useCallback(async () => {
    if (!hasGps || latitude === undefined || longitude === undefined) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setErrorMsg(t('weather.unavailableOffline'));
      return;
    }

    const controller = new AbortController();
    try {
      setLoading(true);
      setErrorMsg(null);
      const result = await fetchFieldWeather(latitude, longitude, controller.signal);
      setForecast(result);
    } catch {
      setErrorMsg(t('weather.fetchError'));
    } finally {
      setLoading(false);
    }
  }, [hasGps, latitude, longitude, t]);

  useEffect(() => {
    void loadWeather();
  }, [loadWeather]);

  if (!hasGps) {
    return (
      <div className="p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 flex items-start gap-3">
        <CloudRain className="w-5 h-5 text-sky-700 dark:text-sky-400 shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-sky-900 dark:text-sky-200">
          <div className="font-bold">{t('weather.title')}</div>
          <p className="mt-0.5 opacity-90">{t('weather.missingGps')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sky-900 dark:text-sky-100">
          <CloudRain className="w-5 h-5 text-sky-700 dark:text-sky-400" />
          <span className="font-bold text-sm sm:text-base">{t('weather.title')}</span>
        </div>
        <button
          type="button"
          onClick={() => void loadWeather()}
          disabled={loading}
          className="px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-stone-900 border border-sky-200 dark:border-sky-800 text-xs font-semibold flex items-center gap-1"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{t('weather.refresh')}</span>
        </button>
      </div>

      {errorMsg && !forecast && (
        <p className="text-xs sm:text-sm text-sky-900/90 dark:text-sky-200">{errorMsg}</p>
      )}

      {forecast && (
        <>
          {forecast.alerts.length > 0 && (
            <div className="space-y-1.5">
              {forecast.alerts.map((alert, i) => (
                <div
                  key={i}
                  className="p-2.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-xs font-semibold flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{alert}</span>
                </div>
              ))}
            </div>
          )}

          {/* Current Conditions */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-white/80 dark:bg-stone-900/80">
              <div className="text-stone-500 flex items-center gap-1">
                <Thermometer className="w-3.5 h-3.5" />
                {t('weather.temperature')}
              </div>
              <div className="font-extrabold text-base mt-0.5">{forecast.temperatureC}°C</div>
            </div>
            <div className="p-2.5 rounded-xl bg-white/80 dark:bg-stone-900/80">
              <div className="text-stone-500 flex items-center gap-1">
                <Droplets className="w-3.5 h-3.5" />
                {t('weather.humidity')}
              </div>
              <div className="font-extrabold text-base mt-0.5">{forecast.humidityPct}%</div>
            </div>
            <div className="p-2.5 rounded-xl bg-white/80 dark:bg-stone-900/80">
              <div className="text-stone-500 flex items-center gap-1">
                <Wind className="w-3.5 h-3.5" />
                {t('weather.wind')}
              </div>
              <div className="font-extrabold text-base mt-0.5">{forecast.windSpeedKmh} km/h</div>
            </div>
            <div className="p-2.5 rounded-xl bg-white/80 dark:bg-stone-900/80">
              <div className="text-stone-500 flex items-center gap-1">
                <CloudRain className="w-3.5 h-3.5" />
                {t('weather.expectedRain')}
              </div>
              <div className="font-extrabold text-base mt-0.5">
                {forecast.expectedRainfallMm48h} mm
              </div>
            </div>
          </div>

          {/* Rain Probabilities 1h / 5h / 12h / 24h / 48h */}
          <div>
            <div className="text-xs font-bold text-sky-900 dark:text-sky-200 mb-1.5">
              {t('weather.rainProbability')}
            </div>
            <div className="grid grid-cols-5 gap-1.5 text-center text-xs">
              {(
                [
                  ['1h', forecast.rainProb1h],
                  ['5h', forecast.rainProb5h],
                  ['12h', forecast.rainProb12h],
                  ['24h', forecast.rainProb24h],
                  ['48h', forecast.rainProb48h],
                ] as const
              ).map(([horizon, prob]) => (
                <div
                  key={horizon}
                  className="p-2 rounded-xl bg-white/80 dark:bg-stone-900/80 border border-sky-100 dark:border-sky-900"
                >
                  <div className="text-[11px] text-stone-500">{horizon}</div>
                  <div className="font-extrabold text-sm text-sky-800 dark:text-sky-300">
                    {prob}%
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="text-[11px] text-sky-900/75 dark:text-sky-300/75 flex flex-wrap justify-between gap-2">
            <span>
              {t('weather.forecastTime')}: {forecast.forecastTimestamp.replace('T', ' ')}
            </span>
            <span>
              {t('weather.lastUpdated')}: {new Date(forecast.fetchedAt).toLocaleTimeString()}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
