import { useEffect } from 'react';
import { highlightNotification } from './notificationTargets.js';

export function useNotificationHighlight(route, anchor, rootRef, onFinish) {
  useEffect(() => {
    if (!route || !anchor) return undefined;
    const root = rootRef?.current || document;
    const selector = `[data-notification-anchor="${anchor}"]`;
    let stopHighlight;
    let delay;
    let observer;
    const reveal = (fallback = false) => {
      if (stopHighlight) return;
      let node;
      if (route.itemId && !fallback) {
        node = root.querySelector(`[data-notification-id="${CSS.escape(route.itemId)}"]`);
        if (!node) return;
      }
      node ||= root.querySelector(selector);
      if (!node) return;
      observer?.disconnect();
      clearTimeout(delay);
      stopHighlight = highlightNotification(node, route.token, { onFinish: () => onFinish?.(route) });
    };
    const frame = requestAnimationFrame(() => {
      reveal();
      if (stopHighlight) return;
      observer = new MutationObserver(() => reveal());
      observer.observe(root, { childList: true, subtree: true });
      delay = setTimeout(() => {
        observer.disconnect();
        reveal(true);
      }, 1800);
    });
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      clearTimeout(delay);
      stopHighlight?.();
    };
  }, [route, anchor, rootRef, onFinish]);
}
