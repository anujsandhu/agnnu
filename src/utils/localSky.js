import { useEffect, useState } from 'react';
import { getNativeCurrentLocation } from './notifications.js';
import { Capacitor } from '@capacitor/core';
import { AppPermissions } from './appPermissionsPlugin.js';
import { fetchSkyForecast, selectSkyForecast, SKY_CACHE } from '../services/skyForecast.js';

const colors = {
  clear: ['#86bfe2', '#ffe5bf', '#142441', '#413c53'],
  cloud: ['#afc3d1', '#ebe8e1', '#202c41', '#475467'],
  rain: ['#7199ae', '#cbdcde', '#172b3a', '#304957'],
  fog: ['#b3c1bf', '#e6e0d5', '#303942', '#50595d'],
  snow: ['#b4d3e3', '#fcfbff', '#24384c', '#526981'],
  storm: ['#8c8ba4', '#c6c9d8', '#1f2035', '#424059']
};

export function useLocalSky(enabled, locationAllowed, online) {
  const [grid, setGrid] = useState('');
  useEffect(() => {
    if (!enabled || !locationAllowed || !online) {
      setGrid('');
      return;
    }
    let active = true;
    let lastRead = 0;
    async function locate() {
      if (document.hidden || Date.now() - lastRead < 600000) return;
      lastRead = Date.now();
      const location = await getNativeCurrentLocation(false);
      if (active) setGrid(location.granted && Number.isFinite(location.lat) && Number.isFinite(location.lng)
        ? location.lat.toFixed(1) + ',' + location.lng.toFixed(1) : '');
    }
    void locate();
    const timer = setInterval(locate, 60000);
    document.addEventListener('visibilitychange', locate);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', locate);
    };
  }, [enabled, locationAllowed, online]);

  const [reading, setReading] = useState(() => {
    try { return JSON.parse(localStorage.getItem(SKY_CACHE)); } catch { return null; }
  });
  useEffect(() => {
    if (!enabled || !reading) return;
    try { localStorage.setItem(SKY_CACHE, JSON.stringify(reading)); } catch { /* Storage may be full. */ }
  }, [enabled, reading]);

  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;
    let active = true;
    async function restore() {
      try {
        const { forecast } = await AppPermissions.syncWeatherPreferences({ enabled, grid });
        if (!active || !enabled || !forecast) return;
        const stored = JSON.parse(forecast);
        if ((!grid || stored.grid === grid) && selectSkyForecast(stored)) {
          setReading(prev => !prev || prev.fetchedAt < stored.fetchedAt ? stored : prev);
        }
      } catch { /* The previous forecast remains usable. */ }
    }
    void restore();
    const onResume = () => { if (!document.hidden) void restore(); };
    document.addEventListener('visibilitychange', onResume);
    return () => { active = false; document.removeEventListener('visibilitychange', onResume); };
  }, [enabled, grid]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!enabled) return;
    let request;
    let lastAttempt = 0;
    function refresh() {
      if (document.visibilityState === 'hidden') return;
      const time = Date.now();
      setNow(time);
      if (!online || !grid || time - lastAttempt < 1800000) return;
      lastAttempt = time;
      request = new AbortController();
      const signal = request.signal;
      const timeout = setTimeout(() => request.abort(), 8000);
      fetchSkyForecast(grid, signal).then(record => {
        if (!signal.aborted) setReading(prev => prev?.grid === grid && prev.fetchedAt > record.fetchedAt ? prev : record);
      }).catch(() => {}).finally(() => clearTimeout(timeout));
    }
    refresh();
    const timer = setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      request?.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [enabled, grid, online]);
  const weather = enabled && (!grid || reading?.grid === grid) ? selectSkyForecast(reading, now) : null;
  const hour = new Date(now).getHours();
  const day = weather?.daylight ?? (hour >= 6 && hour < 18);
  const condition = weather?.theme || 'clear';
  const [top, bottom, nightTop, nightBottom] = colors[condition];
  const glow = condition === 'clear' ? (day ? '#fff2bd' : '#dfebff') : (day ? '#ffffff85' : '#aabbd540');
  const atmosphere = condition === 'rain' ? 'repeating-linear-gradient(110deg, transparent 0 19px, #b7d5e43b 20px, transparent 21px 35px), ' : '';
  return {
    forecast: weather,
    condition,
    theme: day ? 'light' : 'dark',
    background: atmosphere + 'radial-gradient(ellipse at 78% 12%, ' + glow + ' 0%, transparent 36%), linear-gradient(165deg, ' +
      (day ? top : nightTop) + ', ' + (day ? bottom : nightBottom) + ')'
  };
}
