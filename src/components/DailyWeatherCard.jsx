import { useEffect, useState } from 'react';
import { Cloud, CloudFog, CloudLightning, CloudRain, Moon, Snowflake, Sun } from '@phosphor-icons/react';
import { fetchSkyForecast, selectSkyForecast, SKY_CACHE } from '../services/skyForecast.js';
import { sendAiFlirtNotification } from '../services/firestore.js';
import { generateWeatherCareNote } from '../services/groq.js';

const WEATHER_ICONS = {
  cloud: Cloud, fog: CloudFog, rain: CloudRain, snow: Snowflake, storm: CloudLightning
};

export default function DailyWeatherCard({ me, partnerName, myLocation, partnerLocation, isOnline, onFeedback }) {
  const location = partnerLocation || myLocation;
  // Forecasts only need approximate coordinates. The AI only receives the decoded weather.
  const latitude = Number.isFinite(location?.lat) ? location.lat.toFixed(1) : null;
  const longitude = Number.isFinite(location?.lng) ? location.lng.toFixed(1) : null;
  const grid = latitude !== null && longitude !== null ? `${latitude},${longitude}` : null;
  const cacheKey = partnerLocation ? 'agnnu.weather.partner.v1' : SKY_CACHE;
  const [reading, setReading] = useState(null);
  const [now, setNow] = useState(Date.now);
  const [sending, setSending] = useState(false);
  const [sentKey, setSentKey] = useState('');
  const weather = reading?.grid === grid ? selectSkyForecast(reading, now) : null;
  const canSend = Boolean(partnerLocation && isOnline && weather);
  const reminderKey = weather ? `${grid}:${weather.theme}:${weather.temperature}` : '';

  useEffect(() => {
    if (!grid) return;
    let cached;
    try { cached = JSON.parse(localStorage.getItem(cacheKey)); } catch { /* Optional cache. */ }
    setReading(cached?.grid === grid ? cached : null);
    let lastAttempt = cached?.grid === grid && selectSkyForecast(cached) ? cached.fetchedAt : 0;
    let request;
    const refresh = () => {
      if (document.hidden) return;
      const time = Date.now();
      setNow(time);
      if (!isOnline || time - lastAttempt < 20 * 60_000) return;
      lastAttempt = time;
      request = new AbortController();
      const signal = request.signal;
      const timeout = setTimeout(() => request.abort(), 8000);
      fetchSkyForecast(grid, signal).then(record => {
        if (signal.aborted) return;
        setReading(record);
        try { localStorage.setItem(cacheKey, JSON.stringify(record)); } catch { /* Optional cache. */ }
      }).catch(() => {
        if (!signal.aborted) setReading(previous => previous || { grid });
      }).finally(() => clearTimeout(timeout));
    };
    refresh();
    const interval = setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
      request?.abort();
    };
  }, [grid, cacheKey, isOnline]);

  const sendReminder = async () => {
    if (!canSend || sending || sentKey === reminderKey) return;
    setSending(true);
    try {
      const body = await generateWeatherCareNote({
        condition: weather.label, temperature: weather.temperature, tip: weather.tip
      });
      await sendAiFlirtNotification({
        from: me, title: 'A little weather care', body, triggerReason: 'weather_care'
      });
      setSentKey(reminderKey);
      onFeedback(`Care reminder sent to ${partnerName}`);
    } catch {
      onFeedback('Could not send the care reminder. Try again.');
    } finally {
      setSending(false);
    }
  };

  const Icon = WEATHER_ICONS[weather?.theme] || (weather?.daylight === false ? Moon : Sun);
  return (
    <section
      className="daily-card daily-weather"
      data-weather={weather?.theme || 'unknown'}
      data-night={weather?.daylight === false}
      aria-labelledby="daily-weather-title"
    >
      <div className="daily-weather-reading">
        <div>
          <h3 id="daily-weather-title">{partnerLocation ? `Weather near ${partnerName}` : 'Local weather'}</h3>
          {weather && <p><strong>{weather.temperature}°C</strong> {weather.label}</p>}
        </div>
        {weather && <Icon size={42} weight="duotone" aria-hidden="true" />}
      </div>
      {weather ? (
        <>
          <p className="daily-weather-tip">{weather.tip}{!isOnline && ' · Saved hourly forecast'}</p>
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="text-xs text-[var(--text-muted)] underline">Weather by Open-Meteo</a>
          {partnerLocation && (
            <button type="button" className="daily-reminder" onClick={sendReminder}
              disabled={!canSend || sending || sentKey === reminderKey}>
              {sending ? 'Preparing reminder…' : sentKey === reminderKey ? 'Reminder sent' : `Send care reminder to ${partnerName}`}
            </button>
          )}
        </>
      ) : (
        <p className="daily-weather-tip">{!grid ? 'Available when a location is shared.' :
          !isOnline ? 'Connect to load the weather.' :
          reading?.grid === grid ? 'Weather is temporarily unavailable.' : 'Loading weather…'}</p>
      )}
    </section>
  );
}
