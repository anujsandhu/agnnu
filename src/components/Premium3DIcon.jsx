import heart from '../assets/premium/heart.webp?inline';
import camera from '../assets/premium/camera.webp?inline';
import study from '../assets/premium/study.webp?inline';
import album from '../assets/premium/album.webp?inline';

const OFFLINE_ICONS = { heart, camera, study, album };

const ICONS = new Set([
  'heart', 'whisper', 'camera', 'soundtrack', 'signal', 'calendar', 'study', 'album',
  'location', 'mood', 'hug', 'kiss', 'letters', 'plans', 'reflection', 'morning', 'evening', 'sparkle'
]);

export default function Premium3DIcon({ name, size = 28, label, selected = false, className = '' }) {
  if (!ICONS.has(name)) return null;
  return (
    <img
      src={OFFLINE_ICONS[name] || `${import.meta.env.BASE_URL}icons/premium/${name}.webp`}
      width={size}
      height={size}
      alt={label || ''}
      draggable={false}
      decoding="async"
      data-selected={selected || undefined}
      className={`premium-icon ${className}`.trim()}
    />
  );
}
