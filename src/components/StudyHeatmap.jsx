import { useMemo, useState } from 'react';
import { CaretDown } from '@phosphor-icons/react';
import StudyIcon from './study/StudyIcon.jsx';
import { CardArtwork } from './ui/CardArtwork.jsx';
import {
  buildStudyHeatmapWeeks,
  mergeDailyActivityMaps
} from '../utils/studyStorage.js';
import { getIstDateKey } from '../utils/istTime.js';

const HEATMAP_STYLES = {
  0: {
    backgroundColor: 'rgba(148, 163, 184, 0.18)',
    borderColor: 'rgba(148, 163, 184, 0.24)'
  },
  1: {
    backgroundColor: '#9be9a8',
    borderColor: 'rgba(64, 196, 99, 0.45)'
  },
  2: {
    backgroundColor: '#40c463',
    borderColor: 'rgba(48, 161, 78, 0.55)'
  },
  3: {
    backgroundColor: '#30a14e',
    borderColor: 'rgba(33, 110, 57, 0.65)'
  },
  4: {
    backgroundColor: '#216e39',
    borderColor: 'rgba(20, 83, 45, 0.8)'
  }
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function computeWindowStreaks(dailyMap = {}) {
  const keys = Object.keys(dailyMap).filter((k) => {
    const rec = dailyMap[k];
    return rec && ((rec.minutes || 0) > 0 || (rec.quizzes || 0) > 0 || (rec.tasks || 0) > 0);
  });
  const activeSet = new Set(keys);
  const todayKey = getIstDateKey();
  const now = Date.now();
  let current = 0;
  const offset = activeSet.has(todayKey) ? 0 : 1;
  for (let i = offset; i < 365; i++) {
    const k = getIstDateKey(now - i * 86_400_000);
    if (activeSet.has(k)) current += 1;
    else break;
  }

  let best = current;
  const sorted = keys
    .map((k) => Date.parse(`${k}T00:00:00Z`))
    .filter((ms) => Number.isFinite(ms))
    .sort((a, b) => a - b);
  let run = 0;
  let prev = null;
  for (const ms of sorted) {
    if (prev !== null && Math.round((ms - prev) / 86_400_000) === 1) run += 1;
    else run = 1;
    if (run > best) best = run;
    prev = ms;
  }
  return { current, best, activeTotal: activeSet.size };
}

/**
 * LeetCode / GitHub-style green contribution chart showing study streak consistency.
 */
export default function StudyHeatmap({
  id,
  myName = 'Me',
  partnerName = 'Partner',
  myDailyActivity = {},
  partnerDailyActivity = null,
  haptic
}) {
  const [ownerView, setOwnerView] = useState('me'); // 'me' | 'partner' | 'together'
  const [selectedDay, setSelectedDay] = useState(null);

  const activeMap = useMemo(() => {
    if (ownerView === 'partner') return partnerDailyActivity || {};
    if (ownerView === 'together') return mergeDailyActivityMaps(myDailyActivity, partnerDailyActivity || {});
    return myDailyActivity || {};
  }, [ownerView, myDailyActivity, partnerDailyActivity]);

  const heatmap = useMemo(() => buildStudyHeatmapWeeks(activeMap, 18), [activeMap]);
  const streaks = useMemo(() => computeWindowStreaks(activeMap), [activeMap]);

  const monthByWeek = useMemo(() => {
    const map = new Map();
    for (const m of heatmap.monthLabels) {
      map.set(m.weekIndex, m.label);
    }
    return map;
  }, [heatmap.monthLabels]);

  const recentDays = useMemo(() => heatmap.weeks.flat().filter((cell) => !cell.isFuture).slice(-7), [heatmap.weeks]);
  const inspected = selectedDay || recentDays.at(-1);

  return (
    <section id={id} className="study-card study-panel relative overflow-hidden" aria-labelledby="study-activity-title">
      <CardArtwork src="/us-cards/specialdays.webp" opacity={0.07} />
      <div className="relative z-10">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <StudyIcon name="activity" className="h-10 w-10 shrink-0" active={streaks.current > 0} />
            <div>
              <h2 id="study-activity-title" className="m-0 text-[15px] font-semibold">Study activity</h2>
              <p className="m-0 mt-0.5 text-[11px] text-[var(--text-muted)]">Last 7 days</p>
            </div>
          </div>

          {/* View Switcher: Me / Partner / Together */}
          <div className="study-activity-owners flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] p-0.5">
            {[
              { id: 'me', label: myName },
              { id: 'partner', label: partnerName },
              { id: 'together', label: 'Both' }
            ].map((tab) => {
              const active = ownerView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    haptic?.(5);
                    setOwnerView(tab.id);
                    setSelectedDay(null);
                  }}
                  className="rounded-full px-2.5 py-1 text-[10.5px] font-semibold text-[var(--text-muted)] transition cursor-pointer"
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <ul className="study-activity-week" aria-label="Last seven days">
          {recentDays.map((cell) => (
            <li key={cell.dateKey} data-today={cell.isToday || undefined}>
              <span className="sr-only">{cell.label}{cell.isToday ? ' (Today)' : ''}: {cell.minutes} minutes, {cell.tasks} tasks, {cell.quizzes} quizzes</span>
              <span aria-hidden="true" className="study-activity-day-label">{WEEKDAYS[cell.weekday]}</span>
              <span
                aria-hidden="true"
                className="study-activity-day-cell"
                style={cell.level > 0 ? { borderBottomColor: HEATMAP_STYLES[cell.level].backgroundColor } : undefined}
              >
                {cell.minutes > 0 ? `${cell.minutes}m` : cell.level > 0 ? '●' : '–'}
              </span>
            </li>
          ))}
        </ul>

        <details className="study-activity-history">
          <summary>
            <span>18-week history</span><CaretDown size={16} aria-hidden="true" />
          </summary>

          {/* Key Streak Pills */}
          <div className="mb-3 grid grid-cols-3 gap-2">
            <div className="app-well flex flex-wrap items-center gap-1 px-2 py-2">
              <StudyIcon name="activity" className="size-5 shrink-0" />
              <div className="min-w-0">
                <div className="text-[10px] text-[var(--text-muted)]">Current</div>
                <div className="font-mono-num text-[13px] font-semibold text-[var(--text-primary)]">
                  {streaks.current}d streak
                </div>
              </div>
            </div>
            <div className="app-well flex flex-wrap items-center gap-1 px-2 py-2">
              <StudyIcon name="trophy" className="size-5 shrink-0" />
              <div className="min-w-0">
                <div className="text-[10px] text-[var(--text-muted)]">Max streak</div>
                <div className="font-mono-num text-[13px] font-semibold text-[var(--text-primary)]">
                  {streaks.best} days
                </div>
              </div>
            </div>
            <div className="app-well flex flex-wrap items-center gap-1 px-2 py-2">
              <StudyIcon name="tasks" className="size-5 shrink-0" />
              <div className="min-w-0">
                <div className="text-[10px] text-[var(--text-muted)]">Active (18w)</div>
                <div className="font-mono-num text-[13px] font-semibold text-[var(--text-primary)]">
                  {heatmap.activeDays} days
                </div>
              </div>
            </div>
          </div>

          {/* LeetCode-style Green Contribution Grid */}
          <div className="app-well p-3">
            <div className="no-scrollbar overflow-x-auto pb-1">
              <div className="inline-flex min-w-full flex-col gap-1.5">
                {/* Month Header Row */}
                <div className="flex items-center gap-[3.5px] pl-7">
                  {heatmap.weeks.map((_, wIdx) => (
                    <div
                      key={`m-${wIdx}`}
                      className="w-[13px] shrink-0 text-[9.5px] font-medium text-[var(--text-muted)] whitespace-nowrap"
                    >
                      {monthByWeek.get(wIdx) || ''}
                    </div>
                  ))}
                </div>

                {/* Matrix: 7 Day Rows x N Weeks */}
                <div className="flex gap-1.5">
                  <div className="grid w-5.5 shrink-0 grid-rows-7 gap-[3.5px] text-[9px] font-medium text-[var(--text-muted)]">
                    <span className="leading-[13px]" />
                    <span className="leading-[13px]">Mon</span>
                    <span className="leading-[13px]" />
                    <span className="leading-[13px]">Wed</span>
                    <span className="leading-[13px]" />
                    <span className="leading-[13px]">Fri</span>
                    <span className="leading-[13px]" />
                  </div>

                  <div className="flex gap-[3.5px]">
                    {heatmap.weeks.map((col, wIdx) => (
                      <div key={`w-${wIdx}`} className="grid grid-rows-7 gap-[3.5px]">
                        {col.map((cell) => {
                          if (cell.isFuture) {
                            return <div key={cell.dateKey} className="h-[13px] w-[13px]" />;
                          }
                          const isPicked = inspected?.dateKey === cell.dateKey;
                          const style = HEATMAP_STYLES[cell.level] || HEATMAP_STYLES[0];
                          return (
                            <button
                              key={cell.dateKey}
                              type="button"
                              onClick={() => {
                                haptic?.(4);
                                setSelectedDay(cell);
                              }}
                              title={`${cell.dateKey}: ${cell.minutes}m studied`}
                              aria-label={`${cell.label}: ${cell.minutes} minutes, ${cell.quizzes} quizzes`}
                              style={style}
                              className={`h-[13px] w-[13px] rounded-[3px] border transition-transform active:scale-90 cursor-pointer ${
                                cell.isToday
                                  ? 'ring-2 ring-emerald-400/90 ring-offset-1 ring-offset-transparent'
                                  : isPicked
                                    ? 'ring-2 ring-[var(--text-primary)]/60'
                                    : ''
                              }`}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer: Inspected Day Readout + Less/More Scale */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-[11px] text-[var(--text-muted)]">
              <div className="min-w-0 truncate">
                {inspected ? (
                  <span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      {inspected.label}{inspected.isToday ? ' (Today)' : ''}
                    </span>
                    {' · '}
                    <span className="font-mono-num text-emerald-500 font-semibold">
                      {inspected.minutes}m
                    </span>
                    {inspected.quizzes > 0 ? ` · ${inspected.quizzes} quiz` : ''}
                    {inspected.tasks > 0 ? ` · ${inspected.tasks} task` : ''}
                  </span>
                ) : (
                  <span>Tap any square to inspect daily study</span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1 text-[10px]">
                <span>Less</span>
                {[0, 1, 2, 3, 4].map((lvl) => (
                  <span
                    key={lvl}
                    style={HEATMAP_STYLES[lvl]}
                    className="inline-block h-[10px] w-[10px] rounded-[2px] border"
                  />
                ))}
                <span>More</span>
              </div>
            </div>
          </div>
        </details>
      </div>
    </section>
  );
}
