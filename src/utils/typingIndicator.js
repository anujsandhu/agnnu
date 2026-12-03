import { useCallback, useEffect, useRef } from 'react';
import { updatePartnerTyping } from '../services/firestore.js';

const TYPING_LABELS = {
  alarm: 'Composing an alarm…',
  whisper: 'Writing a secret whisper…',
  note: 'Writing a love note…',
  daily: 'Writing a daily check-in note…',
  question: 'Answering today’s question…',
  bucket: 'Adding to your bucket list…',
  message: 'Typing a message…'
};

export function getTypingContextLabel(target) {
  return TYPING_LABELS[target] || TYPING_LABELS.message;
}

export function isTypingFresh(entry, now = Date.now()) {
  return Boolean(entry?.active && entry?.at && now - entry.at < 5500);
}

/**
 * Throttled live typing broadcaster for the active partner.
 * Emits immediately on keystrokes (at most once per 550ms) and clears automatically after 2.2s idle or blur/submit.
 */
export function useTypingReporter(me, target = 'message') {
  const activeRef = useRef(false);
  const lastSentAtRef = useRef(0);
  const clearTimerRef = useRef(null);

  const stopTyping = useCallback(() => {
    if (clearTimerRef.current) {
      clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }
    if (activeRef.current) {
      activeRef.current = false;
      updatePartnerTyping(me, false, '').catch(() => {});
    }
  }, [me]);

  const notifyTyping = useCallback(() => {
    const now = Date.now();
    if (!activeRef.current || now - lastSentAtRef.current >= 550) {
      activeRef.current = true;
      lastSentAtRef.current = now;
      updatePartnerTyping(me, true, target).catch(() => {});
    }
    if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
    clearTimerRef.current = setTimeout(() => {
      activeRef.current = false;
      updatePartnerTyping(me, false, '').catch(() => {});
    }, 2200);
  }, [me, target]);

  useEffect(() => () => stopTyping(), [stopTyping]);

  return { notifyTyping, stopTyping };
}
