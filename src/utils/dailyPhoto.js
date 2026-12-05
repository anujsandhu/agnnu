import { getIstDateKey } from './istTime.js';
import { sanitizeImageUrl } from './sanitizeUrl.js';

// Older releases stored two time slots. Display the latest photo for each person.
export function getDailyPhoto(record, who) {
  const morning = record?.morning?.[who];
  const evening = record?.evening?.[who];
  if (!evening?.imageUrl) return morning?.imageUrl ? { entry: morning, slot: 'morning' } : null;
  if (!morning?.imageUrl || (evening.at || 0) >= (morning.at || 0)) {
    return { entry: evening, slot: 'evening' };
  }
  return { entry: morning, slot: 'morning' };
}

// Daily uploads also create Album records. Older records encode their capture time in the ID.
export function includeAlbumDailyPhotos(checkins, portraits) {
  const days = new Map(checkins.map(record => [record.dateKey, record]));
  const candidates = portraits.filter(p => /^daily-\d+-/.test(p.id) &&
    ['anuj', 'anvesha'].includes(p.uploadedBy) && sanitizeImageUrl(p.src));
  for (const photo of candidates.sort((a, b) => b.createdAt - a.createdAt)) {
    const at = Number(photo.createdAt) || Number(photo.id.split('-')[1]);
    if (!Number.isFinite(at) || at <= 0) continue;
    const day = photo.dailyDateKey || getIstDateKey(at);
    const existing = days.get(day) || { dateKey: day };
    if (getDailyPhoto(existing, photo.uploadedBy)) continue;
    const slot = photo.dailySlot === 'evening' ? 'evening' : 'morning';
    days.set(day, { ...existing, [slot]: { ...existing[slot], [photo.uploadedBy]: { imageUrl: photo.src, at } } });
  }
  return [...days.values()].sort((a, b) => String(b.dateKey).localeCompare(String(a.dateKey)));
}
