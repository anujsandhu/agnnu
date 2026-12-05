import { createContext } from 'react';

export const WeatherMovieContext = createContext('cloud');

export function weatherMovieScene(condition, theme) {
  if (condition === 'clear' && theme === 'dark') return 'night';
  return ['clear', 'cloud', 'fog', 'rain', 'snow', 'storm'].includes(condition) ? condition : 'cloud';
}
