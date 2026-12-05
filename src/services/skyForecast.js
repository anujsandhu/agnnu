import { describeDailyWeather } from './dailyWeather.js';

export const SKY_CACHE = 'agnnu.weather.hourly.v1';
export const HOUR = 3600000;

export function selectSkyForecast(record, now = Date.now()) {
  const hours = record?.data?.hourly;
  if (!Array.isArray(hours?.time)) return null;
  const index = hours.time.findIndex(t => t * 1000 <= now && now < t * 1000 + HOUR);
  if (index < 0) return null;
  const at = i => {
    const daylight = hours.is_day?.[i];
    if (daylight !== 0 && daylight !== 1) return null;
    return describeDailyWeather({ weather_code: hours.weather_code?.[i], temperature_2m: hours.temperature_2m?.[i], is_day: daylight });
  };
  const weather = at(index);
  if (!weather) return null;
  const upcoming = [];
  for (let i = index + 1; i <= index + 3 && i < hours.time.length; i++) {
    const next = at(i);
    if (next) upcoming.push({ ...next, time: hours.time[i] * 1000 });
  }
  return { ...weather, upcoming };
}

export async function fetchSkyForecast(grid, signal) {
  const [latitude, longitude] = grid.split(',');
  const query = new URLSearchParams({ latitude, longitude, hourly: 'temperature_2m,weather_code,is_day', forecast_hours: '72', timeformat: 'unixtime' });
  const response = await fetch('https://api.open-meteo.com/v1/forecast?' + query, { signal });
  if (!response.ok) throw new Error('Weather unavailable');
  const record = { grid, fetchedAt: Date.now(), data: await response.json() };
  if (!selectSkyForecast(record)) throw new Error('Incomplete weather forecast');
  return record;
}
