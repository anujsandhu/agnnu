import { useEffect, useState } from 'react';
import { Keyboard } from '@capacitor/keyboard';
import { StatusBar, Style } from '@capacitor/status-bar';
import { COLOR_TOKENS } from '../config/designTokens.js';

const isCapacitorNative = () =>
  typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());

/**
 * Integrates native Android StatusBar theme styling and Keyboard visibility tracking
 * so overlays and the floating bottom dock adapt cleanly without obstructing inputs.
 */
export function useNativeChrome(resolvedTheme = 'dark', weatherCanvas) {
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const color = weatherCanvas || COLOR_TOKENS[resolvedTheme]?.canvas || COLOR_TOKENS.dark.canvas;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
    if (!isCapacitorNative()) return;
    const isLight = resolvedTheme === 'light';
    StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {});
    StatusBar.setStyle({ style: isLight ? Style.Light : Style.Dark }).catch(() => {});
    StatusBar.setBackgroundColor({ color }).catch(() => {});
  }, [resolvedTheme, weatherCanvas]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;

    let cleanups = [];
    let nativeKeyboardVisible = false;
    let baselineHeight = Math.max(window.innerHeight || 0, window.visualViewport?.height || 0);

    const isEditableTarget = (el) => {
      if (!el || !(el instanceof HTMLElement)) return false;
      if (el.isContentEditable) return true;
      if (el.tagName === 'TEXTAREA') return !el.readOnly && !el.disabled;
      if (el.tagName === 'INPUT') {
        const type = (el.getAttribute('type') || 'text').toLowerCase();
        return ![
          'checkbox',
          'radio',
          'range',
          'button',
          'submit',
          'reset',
          'file',
          'color',
          'date',
          'time',
          'datetime-local',
          'month',
          'week'
        ].includes(type);
      }
      return false;
    };

    const syncKeyboardFlag = (open) => {
      if (open) document.documentElement.dataset.keyboardOpen = '1';
      else delete document.documentElement.dataset.keyboardOpen;
      setKeyboardOpen(open);
    };

    if (isCapacitorNative()) {
      const showHandler = () => {
        nativeKeyboardVisible = true;
        syncKeyboardFlag(true);
      };
      const hideHandler = () => {
        nativeKeyboardVisible = false;
        syncKeyboardFlag(false);
      };
      ['keyboardWillShow', 'keyboardDidShow'].forEach((evt) => {
        Keyboard.addListener(evt, showHandler)
          .then((handle) => cleanups.push(() => handle.remove()))
          .catch(() => {});
      });
      ['keyboardWillHide', 'keyboardDidHide'].forEach((evt) => {
        Keyboard.addListener(evt, hideHandler)
          .then((handle) => cleanups.push(() => handle.remove()))
          .catch(() => {});
      });
    }

    const onFocusIn = (e) => {
      if (isEditableTarget(e.target)) {
        syncKeyboardFlag(true);
      }
    };
    const onFocusOut = () => {
      setTimeout(() => {
        if (!nativeKeyboardVisible && !isEditableTarget(document.activeElement)) {
          const vpHeight = window.visualViewport?.height || window.innerHeight || 0;
          const viewportShrunk = baselineHeight - vpHeight > 140;
          if (!viewportShrunk) {
            syncKeyboardFlag(false);
          }
        }
      }, 60);
    };
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    cleanups.push(() => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    });

    // VisualViewport fallback comparing against initial un-shrunk baseline height (works even with adjustResize)
    const onResize = () => {
      const vpHeight = window.visualViewport?.height || window.innerHeight || 0;
      if (vpHeight > baselineHeight) baselineHeight = vpHeight;
      const openByViewport = baselineHeight - vpHeight > 140;
      const open = nativeKeyboardVisible || openByViewport || isEditableTarget(document.activeElement);
      syncKeyboardFlag(open);
    };
    const onWindowFocus = () => {
      nativeKeyboardVisible = false;
      onResize();
    };
    window.visualViewport?.addEventListener('resize', onResize);
    window.addEventListener('resize', onResize);
    window.addEventListener('focus', onWindowFocus);
    cleanups.push(() => {
      window.visualViewport?.removeEventListener('resize', onResize);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('focus', onWindowFocus);
    });

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, []);

  return { keyboardOpen };
}
