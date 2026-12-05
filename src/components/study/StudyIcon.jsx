import activity from '../../assets/study/activity.webp?inline';
import journal from '../../assets/study/journal.webp?inline';
import music from '../../assets/study/music.webp?inline';
import quiz from '../../assets/study/quiz.webp?inline';
import reminder from '../../assets/study/reminder.webp?inline';
import subjects from '../../assets/study/subjects.webp?inline';
import tasks from '../../assets/study/tasks.webp?inline';
import timer from '../../assets/study/timer.webp?inline';
import trophy from '../../assets/study/trophy.webp?inline';

const icons = { activity, journal, music, quiz, reminder, subjects, tasks, timer, trophy };

export default function StudyIcon({ name, className = '', active = false }) {
  return (
    <img
      src={icons[name]}
      width={112}
      height={112}
      alt=""
      draggable={false}
      data-active={active || undefined}
      className={`study-icon ${className}`.trim()}
    />
  );
}
