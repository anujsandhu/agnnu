import { useCallback, useEffect, useState } from 'react';
import { BottomSheet, TrayExpandButton } from './ui/BottomSheet.jsx';

export const US_FEATURES = {
  soundtrack: { title: 'Soundtrack', icon: 'soundtrack', tiles: ['song'] },
  signal: { title: 'Direct Signal', icon: 'signal', tiles: ['alarm'] },
  moments: { title: 'Daily Moments', icon: 'reflection', tiles: ['question', 'quickNotes'] },
  plans: { title: 'Plans & Memories', icon: 'plans', tiles: ['specialDays', 'bucket'] },
  letters: { title: 'Love Letters', icon: 'letters', tiles: ['loveNotes'] },
  whisper: { title: 'Whisper Chat', icon: 'whisper', tiles: [] }
};

const HISTORY_KEY = 'agnnuUsFeature';
const FOCUSED_FEATURES = new Set(['soundtrack', 'signal', 'whisper']);

function readFeature() {
  const key = window.history.state?.[HISTORY_KEY];
  return FOCUSED_FEATURES.has(key) ? key : null;
}

export function useUsNavigation() {
  const [feature, setFeature] = useState(readFeature);

  useEffect(() => {
    const onPopState = () => {
      const next = readFeature();
      if (feature && !next) {
        const event = new CustomEvent('agnnu:back', { cancelable: true, detail: { fromHistory: true } });
        if (!window.dispatchEvent(event)) {
          window.history.pushState({ ...window.history.state, [HISTORY_KEY]: feature }, '');
          return;
        }
      }
      setFeature(next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [feature]);

  const openFeature = useCallback((next) => {
    if (!FOCUSED_FEATURES.has(next)) return;
    const current = readFeature();
    if (current === next) return;
    const state = { ...window.history.state, [HISTORY_KEY]: next };
    if (current) window.history.replaceState(state, '');
    else window.history.pushState(state, '');
    setFeature(next);
  }, []);

  const closeFeature = useCallback(() => {
    if (!readFeature()) return;
    window.history.back();
  }, []);

  return { feature, openFeature, closeFeature };
}

export function UsFeatureTray({ feature, open, onClose, className = '', children }) {
  const { title } = US_FEATURES[feature];
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!open) setExpanded(false);
  }, [open]);

  return (
    <BottomSheet
      open={open}
      label={title}
      align="bottom"
      layer={110}
      expanded={expanded}
      onExpandedChange={setExpanded}
      onClose={onClose}
      onBack={false}
      className={`us-feature-tray ${className}`}
      header={(
        <header className="us-feature-tray-header">
          <h2>{title}</h2>
          <TrayExpandButton expanded={expanded} onChange={setExpanded} label={title} />
        </header>
      )}
    >
      <div className="us-feature-tray-content">{children}</div>
    </BottomSheet>
  );
}
