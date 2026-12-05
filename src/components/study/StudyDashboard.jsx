import { ArrowRight, CaretRight } from '@phosphor-icons/react';
import StudyIcon from './StudyIcon.jsx';
import { CardArtwork } from '../ui/CardArtwork.jsx';

export default function StudyDashboard({ stats, focusStatus, nextTask, onOpenFocus, onOpenTasks }) {
  const pending = stats.totalTasks - stats.completedTasks;

  return (
    <>
      <section className="study-card study-dashboard-hero relative overflow-hidden" aria-labelledby="study-overview-title">
        <CardArtwork src="/us-cards/editorial-sky.webp" opacity={0.5} />
        <div className="study-dashboard-content relative z-10">
          <h2 id="study-overview-title"><StudyIcon name="journal" className="size-9 shrink-0" /> Your study desk</h2>
          <dl className="study-dashboard-stats">
            <div>
              <dt><StudyIcon name="timer" className="size-5 shrink-0" /> Minutes today</dt>
              <dd className="font-mono-num">{stats.todayMinutes}</dd>
            </div>
            <div>
              <dt><StudyIcon name="activity" className="size-5 shrink-0" /> Day streak</dt>
              <dd className="font-mono-num">{stats.streakDays}</dd>
            </div>
          </dl>
          <div className="study-dashboard-action">
            <button type="button" className="study-primary" onClick={onOpenFocus}>
              {focusStatus.running ? 'Return to timer' : 'Open focus timer'}
              <ArrowRight size={16} aria-hidden="true" />
            </button>
            {focusStatus.running && <span>Focusing on {focusStatus.subject}</span>}
          </div>
        </div>
      </section>
      <button type="button" className="study-card study-dashboard-task" onClick={onOpenTasks}>
        <StudyIcon name="tasks" className="size-8 shrink-0" />
        <span className="study-dashboard-task-copy">
          <strong>Study tasks</strong>
          <span>{nextTask?.title || 'Plan a study session'}</span>
        </span>
        <span className="study-dashboard-task-count">{pending} pending</span>
        <CaretRight size={16} aria-hidden="true" className="study-dashboard-task-caret" />
      </button>
    </>
  );
}
