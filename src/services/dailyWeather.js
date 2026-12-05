const conditions = [
  { codes: [0], theme: 'clear', label: 'Clear skies', tip: 'Take a water bottle if you’re heading out.' },
  { codes: [1, 2, 3], theme: 'cloud', label: 'Cloudy', tip: 'Take a light layer if you’ll be out for a while.' },
  { codes: [45, 48], theme: 'fog', label: 'Fog', tip: 'Give yourself extra time if you’re heading out.' },
  { codes: [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82], theme: 'rain', label: 'Rain', tip: 'Grab an umbrella before you head out.' },
  { codes: [71, 73, 75, 77, 85, 86], theme: 'snow', label: 'Snow', tip: 'Bundle up if you’re heading outside.' },
  { codes: [95, 96, 99], theme: 'storm', label: 'Thunderstorms', tip: 'Stay cozy indoors if you can.' }
];

export function describeDailyWeather({ weather_code, temperature_2m, is_day } = {}) {
  if (!Number.isFinite(temperature_2m)) return null;
  const match = conditions.find(({ codes }) => codes.includes(weather_code));
  if (!match) return null;
  const { theme, label, tip } = match;
  return {
    theme, label, tip, daylight: is_day === 1,
    temperature: Math.round(temperature_2m),
    ...(theme === 'clear' && is_day === 0 ? { tip: 'Take a light layer if you’re heading out tonight.' } : {})
  };
}

export async function fetchDailyWeather(latitude, longitude, signal) {
  const query = new URLSearchParams({
    latitude, longitude, current: 'temperature_2m,weather_code,is_day'
  });
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`, { signal });
  if (!response.ok) throw new Error('Weather unavailable');
  const { current } = await response.json();
  return describeDailyWeather(current);
}
