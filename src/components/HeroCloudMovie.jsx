import { useContext, useEffect, useRef, useState } from 'react';

import { WeatherMovieContext } from '../utils/weatherMovie.js';

export default function HeroCloudMovie({ backdrop = false }) {
  const scene = useContext(WeatherMovieContext);
  const base = '/us-cards/';
  const movie = base + (scene === 'cloud' ? 'cloud-motion.webm' : scene + '-sky.webm');
  const poster = base + (scene === 'cloud' ? 'cloud-bank.webp' : scene + '-sky.webp');
  const container = useRef(null);
  const video = useRef(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    const update = () => setPlaying(visible && !document.hidden && !preference.matches);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer.observe(container.current);
    preference.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect();
      preference.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  useEffect(() => {
    if (!video.current) return;
    if (playing) video.current.play().catch(() => {});
    else video.current.pause();
  }, [playing, movie]);

  return (
    <div ref={container} className={backdrop ? 'weather-movie-backdrop' : 'hero-cloud-movie'} aria-hidden="true">
      <video ref={video} src={playing ? movie : undefined}
        poster={poster} preload="none" muted loop playsInline disablePictureInPicture />
    </div>
  );
}
