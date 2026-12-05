import HeroCloudMovie from './HeroCloudMovie.jsx';
import './editorial.css';
import './us.css';
import { Heart, Cloud, CloudFog, CloudRain, CloudLightning, Sun, Moon, Snowflake } from '@phosphor-icons/react';
import Premium3DIcon from './Premium3DIcon.jsx';
import AvatarChip from './AvatarChip.jsx';
import { US_FEATURES } from './UsNavigation.jsx';

const skyIcons = { cloud: Cloud, fog: CloudFog, rain: CloudRain, storm: CloudLightning, snow: Snowflake };
const hourLabel = new Intl.DateTimeFormat(undefined, { hour: 'numeric' });

function SkyReading({ weather, online }) {
  const Icon = skyIcons[weather.theme] || (weather.daylight ? Sun : Moon);
  return <section className="sky-reading" aria-label="Local hourly weather forecast">
    <div className="sky-reading-now">
      <Icon size={24} weight="duotone" aria-hidden="true" />
      <div><small>{online ? 'Local forecast' : 'Saved forecast'}</small><strong>{weather.label} · {weather.temperature}°C</strong></div>
    </div>
    <div className="sky-reading-hours">{weather.upcoming.map(next => {
      const NextIcon = skyIcons[next.theme] || (next.daylight ? Sun : Moon);
      return <div key={next.time}><small>{hourLabel.format(next.time)}</small>
        <span><NextIcon aria-label={next.label} size={15} />{next.temperature}°</span></div>;
    })}</div>
  </section>;
}

export default function UsDashboard({
  forecast, online, me, profile, partnerKey, partnerProfile, name, partnerName, syncLabel, onSyncClick, greeting, daysTogether,
  onNavigate, onCheckin, onGreeting, greetingBusy, checkins, checkinsLoading,
  connection, inlineSections
}) {
  const actions = [
    { id: 'whisper', ...US_FEATURES.whisper, run: () => onNavigate('whisper') },
    { id: 'daily', title: 'Daily Check-in', icon: 'camera', run: onCheckin },
    { id: 'soundtrack', ...US_FEATURES.soundtrack, run: () => onNavigate('soundtrack') },
    { id: 'signal', ...US_FEATURES.signal, run: () => onNavigate('signal') }
  ];

  return (
    <div className="us-dashboard">
      <section className="us-card us-hero" aria-labelledby="us-hero-greeting">
        <div className="us-hero-banner">
          <HeroCloudMovie />
          <div className="us-avatars">
            <AvatarChip src={profile.avatarUrl} name={name} size="us-hero-avatar" textSize="text-base" isPartner={me === 'anvesha'} />
            <AvatarChip src={partnerProfile.avatarUrl} name={partnerName} size="us-hero-avatar" textSize="text-base" isPartner={partnerKey === 'anvesha'} />
            <span className="us-couple-mark"><Heart size={16} weight="fill" aria-hidden="true" /></span>
          </div>
          {Number.isFinite(daysTogether) && (
            <span className="us-day">{daysTogether} {daysTogether === 1 ? 'day' : 'days'} together</span>
          )}
          <h2 id="us-hero-greeting">{greeting.title}, {name}</h2>
          {greeting.subtitle && <p className="us-hero-subtitle">{greeting.subtitle}</p>}
          {onSyncClick ? (
            <button
              type="button"
              className="us-sync-status cursor-pointer bg-transparent p-0 text-xs text-[var(--text-muted)] underline-offset-2 hover:underline"
              onClick={onSyncClick}
            >
              {syncLabel}
            </button>
          ) : (
            <small className="us-sync-status">{syncLabel}</small>
          )}
          <button type="button" className="us-greeting" disabled={greetingBusy} onClick={onGreeting}>
            <Premium3DIcon name="heart" size={18} />
            {greetingBusy ? 'Crafting…' : greeting.buttonLabel || greeting.title}
          </button>
        </div>

        <div className="us-hero-body">
          {forecast && <SkyReading weather={forecast} online={online} />}
          <nav className="us-actions" aria-label="Quick actions">
            {actions.map(({ id, title, icon, run }) => (
              <button type="button" className="us-card" key={id} onClick={run}>
                <Premium3DIcon name={icon} size={40} />
                <span>{title}</span>
              </button>
            ))}
          </nav>
          {connection}
        </div>
      </section>

      <section className="us-card us-home-section us-moments" aria-labelledby="us-todays-moments">
        <div className="us-section-heading">
          <h2 id="us-todays-moments">Today’s check-ins</h2>
          {!checkinsLoading && <small>{checkins.filter(({ complete }) => complete).length} of 2 completed</small>}
        </div>
        {checkins.map(({ id, title, complete }) => (
          <div className="us-list-link" key={id}>
            <Premium3DIcon name={id} size={28} />
            <span><strong>{title}</strong><small>{checkinsLoading ? 'Loading…' : complete ? 'Completed' : 'Pending'}</small></span>
          </div>
        ))}
      </section>

      {inlineSections}
    </div>
  );
}
