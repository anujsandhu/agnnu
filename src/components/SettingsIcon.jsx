import account from '../assets/settings/account.webp?inline';
import appearance from '../assets/settings/appearance.webp?inline';
import haptics from '../assets/settings/haptics.webp?inline';
import layout from '../assets/settings/layout.webp?inline';
import location from '../assets/settings/location.webp?inline';
import notifications from '../assets/settings/notifications.webp?inline';
import pairing from '../assets/settings/pairing.webp?inline';
import privacy from '../assets/settings/privacy.webp?inline';
import settings from '../assets/settings/settings.webp?inline';
import sync from '../assets/settings/sync.webp?inline';
import updates from '../assets/settings/updates.webp?inline';
import wallpaper from '../assets/settings/wallpaper.webp?inline';

const icons = { account, appearance, haptics, layout, location, notifications, pairing, privacy, settings, sync, updates, wallpaper };

export default function SettingsIcon({ name }) {
  return <img className="settings-icon" src={icons[name]} width={112} height={112} alt="" draggable={false} />;
}
