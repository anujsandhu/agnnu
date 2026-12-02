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
export function useNativeChrome(resolvedTheme = 'dark') {
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    if (!isCapacitorNative()) return;
    const isLight = resolvedTheme === 'light';
    StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {});
    StatusBar.setStyle({ style: isLight ? Style.Light : Style.Dark }).catch(() => {});
    const color =
      resolvedTheme === 'light'
        ? COLOR_TOKENS.light.canvas
        : resolvedTheme === 'romance'
          ? COLOR_TOKENS.romance.canvas
          : COLOR_TOKENS.dark.canvas;
    StatusBar.setBackgroundColor({ color }).catch(() => {});
  }, [resolvedTheme]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;

    let cleanups = [];
    if (isCapacitorNative()) {
      Keyboard.addListener('keyboardWillShow', () => {
        document.documentElement.dataset.keyboardOpen = '1';
        setKeyboardOpen(true);
      })
        .then((handle) => cleanups.push(() => handle.remove()))
        .catch(() => {});

      Keyboard.addListener('keyboardWillHide', () => {
        delete document.documentElement.dataset.keyboardOpen;
        setKeyboardOpen(false);
      })
        .then((handle) => cleanups.push(() => handle.remove()))
        .catch(() => {});
    }

    // VisualViewport fallback works cleanly on Android Chrome & WebView PWA too
    const onResize = () => {
      if (!window.visualViewport) return;
      const open = window.innerHeight - window.visualViewport.height > 140;
      if (open) document.documentElement.dataset.keyboardOpen = '1';
      else delete document.documentElement.dataset.keyboardOpen;
      setKeyboardOpen(open);
    };
    window.visualViewport?.addEventListener('resize', onResize);
    cleanups.push(() => window.visualViewport?.removeEventListener('resize', onResize));

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, []);

  return { keyboardOpen };
}
