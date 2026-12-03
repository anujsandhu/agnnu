import { useMemo, useState } from 'react';
import { CalendarCheck, Fire, Trophy } from '@phosphor-icons/react';
import { StudyFlame3D } from './Icons3D.jsx';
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

  const todayCell = useMemo(() => {
    for (let w = heatmap.weeks.length - 1; w >= 0; w--) {
      for (const cell of heatmap.weeks[w]) {
        if (cell.isToday) return cell;
      }
    }
    return null;
  }, [heatmap.weeks]);

  const inspected = selectedDay || todayCell;

  return (
    <div className="app-card-strong relative overflow-hidden p-4 sm:p-5">
      <CardArtwork src="/us-cards/specialdays.webp" opacity={0.16} />
      <div className="relative z-10">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <StudyFlame3D className="h-10 w-10 shrink-0" active={streaks.current > 0} />
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-500">
              Consistency grid
            </div>
            <h2 className="m-0 text-[15px] font-semibold">Study Streak Chart</h2>
          </div>
        </div>

        {/* View Switcher: Me / Partner / Together */}
        <div className="flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] p-0.5">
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
                onClick={() => {
                  haptic?.(5);
                  setOwnerView(tab.id);
                  setSelectedDay(null);
                }}
                className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Key Streak Pills */}
      <div className="mb-3 grid grid-cols-3 gap-2">
        <div className="app-well flex items-center gap-2 px-3 py-2">
          <Fire className="h-4 w-4 shrink-0 text-emerald-500" weight="fill" />
          <div className="min-w-0">
            <div className="text-[10px] text-[var(--text-muted)]">Current</div>
            <div className="font-mono-num text-[13px] font-semibold text-[var(--text-primary)]">
              {streaks.current}d streak
            </div>
          </div>
        </div>
        <div className="app-well flex items-center gap-2 px-3 py-2">
          <Trophy className="h-4 w-4 shrink-0 text-amber-500" weight="fill" />
          <div className="min-w-0">
            <div className="text-[10px] text-[var(--text-muted)]">Max streak</div>
            <div className="font-mono-num text-[13px] font-semibold text-[var(--text-primary)]">
              {streaks.best} days
            </div>
          </div>
        </div>
        <div className="app-well flex items-center gap-2 px-3 py-2">
          <CalendarCheck className="h-4 w-4 shrink-0 text-emerald-500" weight="bold" />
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
      </div>
    </div>
  );
}
