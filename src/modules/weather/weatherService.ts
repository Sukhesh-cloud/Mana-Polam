export interface FieldWeatherForecast {
  latitude: number;
  longitude: number;
  forecastTimestamp: string;
  fetchedAt: string;
  temperatureC: number;
  humidityPct: number;
  windSpeedKmh: number;
  rainProb1h: number;
  rainProb5h: number;
  rainProb12h: number;
  rainProb24h: number;
  rainProb48h: number;
  expectedRainfallMm48h: number;
  alerts: string[];
}

interface OpenMeteoResponse {
  current?: {
    time: string;
    temperature_2m: number;
    relative_humidity_2m: number;
    wind_speed_10m: number;
    weather_code: number;
  };
  hourly?: {
    time: string[];
    precipitation_probability: number[];
    precipitation: number[];
  };
}

function maxSlice(arr: number[], start: number, count: number): number {
  const slice = arr.slice(start, start + count).filter((v) => Number.isFinite(v));
  return slice.length > 0 ? Math.max(...slice) : 0;
}

function sumSlice(arr: number[], start: number, count: number): number {
  const total = arr
    .slice(start, start + count)
    .filter((v) => Number.isFinite(v))
    .reduce((s, v) => s + v, 0);
  return Math.round(total * 10) / 10;
}

function deriveSevereAlerts(
  weatherCode: number,
  rainMm48h: number,
  windKmh: number,
  rainProb12h: number
): string[] {
  const alerts: string[] = [];
  if (weatherCode >= 95) {
    alerts.push('Thunderstorm warning in forecast — avoid spraying & open field work.');
  }
  if (rainMm48h >= 30 || rainProb12h >= 80) {
    alerts.push('Heavy rain likely within 48 hours — hold pesticide/fertilizer application and check drainage bunds.');
  }
  if (windKmh >= 35) {
    alerts.push('High wind speed — avoid foliar spraying.');
  }
  return alerts;
}

export async function fetchFieldWeather(
  latitude: number,
  longitude: number,
  signal?: AbortSignal
): Promise<FieldWeatherForecast> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(latitude)}` +
    `&longitude=${encodeURIComponent(longitude)}` +
    `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code` +
    `&hourly=precipitation_probability,precipitation` +
    `&forecast_days=3&timezone=auto`;

  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Weather API error (${res.status})`);
  }
  const data = (await res.json()) as OpenMeteoResponse;
  if (!data.current || !data.hourly || !data.hourly.time?.length) {
    throw new Error('Incomplete weather forecast payload');
  }

  const currentHourPrefix = data.current.time.slice(0, 13);
  const startIdx = Math.max(
    0,
    data.hourly.time.findIndex((t) => t.startsWith(currentHourPrefix))
  );

  const probs = data.hourly.precipitation_probability ?? [];
  const mm = data.hourly.precipitation ?? [];

  const rainProb1h = maxSlice(probs, startIdx, 1);
  const rainProb5h = maxSlice(probs, startIdx, 5);
  const rainProb12h = maxSlice(probs, startIdx, 12);
  const rainProb24h = maxSlice(probs, startIdx, 24);
  const rainProb48h = maxSlice(probs, startIdx, 48);
  const expectedRainfallMm48h = sumSlice(mm, startIdx, 48);

  return {
    latitude,
    longitude,
    forecastTimestamp: data.current.time,
    fetchedAt: new Date().toISOString(),
    temperatureC: data.current.temperature_2m,
    humidityPct: data.current.relative_humidity_2m,
    windSpeedKmh: data.current.wind_speed_10m,
    rainProb1h,
    rainProb5h,
    rainProb12h,
    rainProb24h,
    rainProb48h,
    expectedRainfallMm48h,
    alerts: deriveSevereAlerts(
      data.current.weather_code,
      expectedRainfallMm48h,
      data.current.wind_speed_10m,
      rainProb12h
    ),
  };
}
