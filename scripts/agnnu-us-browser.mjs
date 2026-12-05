import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// Use a fresh Chromium profile and a local Vite preview with Firebase configuration empty.
const stamp = process.env.AGNNU_SMOKE_STAMP || Date.now();
const origin = process.env.AGNNU_SMOKE_ORIGIN || 'http://127.0.0.1:4183';
const screenshotDir = process.env.AGNNU_SMOKE_SCREENSHOTS;
assert.equal(new URL(origin).hostname, '127.0.0.1', 'Use a local, isolated preview');
const debugPort = Number(process.env.AGNNU_SMOKE_DEBUG_PORT || 9283);
const debuggerUrl = `http://127.0.0.1:${debugPort}`;
const page = await (await fetch(`${debuggerUrl}/json/new?about:blank`, { method: 'PUT' })).json();
assert(page.webSocketDebuggerUrl, 'Start the isolated Chromium browser with remote debugging enabled');
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});
const pending = new Map();
let id = 0;
const events = [];
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data);
  if (!message.id) {
    events.push(message);
    return;
  }
  const waiter = pending.get(message.id);
  pending.delete(message.id);
  if (!waiter) return;
  if (message.error) waiter.reject(Error(message.error.message));
  else waiter.resolve(message.result);
});
function cdp(method, params = {}) {
  return new Promise((resolve, reject) => {
    const request = ++id;
    pending.set(request, { resolve, reject });
    socket.send(JSON.stringify({ id: request, method, params }));
  });
}
async function evaluate(expression) {
  const response = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (response.exceptionDetails) throw Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
  return response.result.value;
}
const run = (fn, ...args) => evaluate(`(${fn})(...${JSON.stringify(args)})`);
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(fn, ...args) {
  for (let trial = 0; trial < 65; trial += 1) {
    const result = await run(fn, ...args);
    if (result) return result;
    await delay(150);
  }
  throw Error(`Timed out waiting for ${fn} ${JSON.stringify(args)}`);
}
function close() { socket.close(); }

const home = () => until(() => document.querySelector('.us-dashboard')?.isConnected &&
  !document.querySelector('.us-feature-tray, .whisper-tray'));
const heading = (title) => until((title) => [...document.querySelectorAll('.us-feature-tray-header h2')].some(h => h.textContent === title), title);
const chat = () => until(() => document.querySelector('input[placeholder^="Message "]') !== null);
const click = async (name, selector = 'button') => {
  assert(await run((name, selector) => {
    const button = [...document.querySelectorAll(selector)].find((b) => b.getAttribute('aria-label') === name || b.textContent.trim() === name);
    if (!button || button.disabled) return false;
    button.click();
    return true;
  }, name, selector), `Could not click ${name}`);
};
const pinStage = (stage) => until((stage) => Boolean(document.querySelector(`.app-lock-experience[data-stage="${stage}"]`)), stage);
const tapPin = async (pin) => {
  for (const digit of pin) await click(digit, '.app-lock-keypad button');
};
const checkFullScreenLock = async () => {
  const result = await run(() => {
    const screen = document.querySelector('.app-lock-experience');
    const { left, top, right, bottom } = screen.getBoundingClientRect();
    const coversViewport = left === 0 && top === 0 && right === innerWidth && bottom === innerHeight;
    const corners = [[1, 1], [innerWidth - 2, 1], [1, innerHeight - 2], [innerWidth - 2, innerHeight - 2]];
    return {
      coversViewport,
      coversApp: corners.every(([x, y]) => screen.contains(document.elementFromPoint(x, y))),
      flatLayout: Boolean(screen.querySelector(':scope > .app-lock-heading') && screen.querySelector(':scope > .app-lock-keypad')),
      appInactive: document.querySelector('main').inert
    };
  });
  assert.deepEqual(result, { coversViewport: true, coversApp: true, flatLayout: true, appInactive: true });
};
const fixturePin = '1357';
const enter = async (selector, value) => {
  await until((selector) => Boolean(document.querySelector(selector)), selector);
  await run((selector) => document.querySelector(selector).focus(), selector);
  await cdp('Input.insertText', { text: value });
};
const metric = async (width, height = 844) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
const touchSwipe = (selector, dx, dy, cancel = false) => run((selector, dx, dy, cancel) => {
  const target = document.querySelector(selector);
  const bounds = target.getBoundingClientRect();
  const emit = (type, offset) => {
    const originX = bounds.x + bounds.width / 2;
    const originY = bounds.y + Math.min(bounds.height / 2, 28);
    const touch = new Touch({ identifier: 1, target, clientX: originX + dx * offset, clientY: originY + dy * offset });
    const ended = type === 'touchend' || type === 'touchcancel';
    target.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: ended ? [] : [touch], changedTouches: [touch] }));
  };
  emit('touchstart', 0);
  emit('touchmove', 0.4);
  emit('touchmove', 1);
  emit(cancel ? 'touchcancel' : 'touchend', 1);
}, selector, dx, dy, cancel);
const shot = async (name) => {
  if (!screenshotDir) return;
  await delay(340);
  const { data } = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  await writeFile(resolve(screenshotDir, `${name}.png`), Buffer.from(data, 'base64'));
};
const open = async (title) => {
  await click(title, '.us-dashboard button');
  if (title === 'Whisper Chat') await chat();
  else await heading(title);
};
const androidBack = async () => assert(await run(() => window.__agnnuOnBack()), 'Android back callback should claim the event');
const back = async () => {
  if (await run(() => Boolean(document.querySelector('.us-feature-tray')))) await androidBack();
  else await click('Back to Us');
  await home();
};
const navigation = ['Soundtrack', 'Direct Signal', 'Whisper Chat'];
const inlineDestinations = {
  'Daily Moments': 'us-inline-moments',
  'Plans & Memories': 'us-inline-plans',
  'Love Letters': 'us-inline-letters'
};
const showInline = async (title) => {
  const id = inlineDestinations[title];
  await until((id) => Boolean(document.getElementById(id)), id);
};
const offline = () => cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
const online = () => cdp('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
const tapNotification = (target) => run((target) => {
  navigator.serviceWorker.dispatchEvent(new MessageEvent('message', {
    data: { type: 'agnnu:notification-action', target }
  }));
}, target);

try {
  if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
  await cdp('Runtime.enable');
  await cdp('Page.enable');
  await cdp('Page.bringToFront');
  await cdp('Network.enable');
  await online();
  await metric(390);
  await cdp('Browser.grantPermissions', { origin, permissions: ['videoCapture', 'geolocation', 'notifications'] });
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: "localStorage.setItem('anvesha_theme_pref_v1', 'light'); localStorage.setItem('anvesha_location_paused_v1', '1');" });
  await cdp('Page.navigate', { url: `${origin}/?us-smoke=${stamp}` });
  await until(() => document.body?.innerText.includes('Anuj & Anvesha') || document.querySelector('main') !== null);
  await delay(400);
  const firebaseConfigured = await run(async () => {
    const { isFirebaseConfigured } = await import('/src/services/firestore.js');
    return isFirebaseConfigured();
  });
  assert.equal(firebaseConfigured, false, 'Disable Firebase in the local Vite preview before running this smoke test');
  if (await run(() => Boolean(document.querySelector('.app-lock-experience[data-stage="setup"]')))) {
    await checkFullScreenLock();
    await shot('28-app-lock-setup');
    await tapPin(fixturePin);
    await pinStage('confirm');
    await checkFullScreenLock();
    await tapPin(fixturePin);
    await until(() => !document.querySelector('.app-lock-experience[data-stage="confirm"]'));
  }
  if (await run(() => Boolean(document.querySelector('.app-lock-experience[data-stage="unlock"]')))) {
    await tapPin(fixturePin);
  }
  if (await run(() => Boolean(document.querySelector('.app-lock-experience[data-stage="bio-offer"]')))) {
    await click('Skip for now', '.app-lock-enrollment button');
  }
  await until(() => !document.querySelector('.app-lock-experience'));
  await delay(400);
  if (await run(() => document.body.innerText.includes('Connect with Secret Code'))) {
    await click('Create & Share Code');
    await click('Generate & Enter App');
    await until(() => !document.body.innerText.includes('Connect with Secret Code'));
  }
  await until(() => document.querySelector('nav[aria-label="Primary navigation"]')?.isConnected);
  await until(() => !document.body.innerText.includes('Permissions required'));
  console.log('Local preview ready');
  await home();

  const durations = [];
  await touchSwipe('.us-topbar', -110, 8, true);
  await home();
  await until(() => {
    const element = document.querySelector('[data-tab-swipe-surface]');
    return getComputedStyle(element).transform === 'none';
  });
  await touchSwipe('.us-topbar', -112, 8);
  await until(() => Boolean(document.querySelector('.daily-experience')));
  await touchSwipe('.daily-topbar', 112, 8);
  await home();
  await shot('01-dashboard');
  await run(() => document.querySelector('[data-tile="mood"]').scrollIntoView({ block: 'start' }));
  await shot('02-connection');
  const shots = ['03-soundtrack', '04-direct-signal', '08-whisper-chat'];
  for (const [index, title] of navigation.entries()) {
    if (title === 'Whisper Chat') await offline();
    const started = performance.now();
    await open(title);
    durations.push([title, Math.round(performance.now() - started)]);
    await shot(shots[index]);
    await back();
    if (title === 'Whisper Chat') {
      await online();
      await until(() => navigator.onLine);
    }
  }
  const inlineShots = {
    'Daily Moments': '05-daily-moments',
    'Plans & Memories': '06-plans-memories',
    'Love Letters': '07-love-letters'
  };
  assert.equal(await run(() => document.querySelectorAll('.us-hero .us-actions button').length), 4);
  assert.equal(await run(() => document.querySelectorAll('.us-hero .us-hero-connection[data-tile="mood"]').length), 1);
  assert.equal(await run(() => document.querySelectorAll('[data-tile="mood"].us-card, .us-dashboard > .us-actions').length), 0);
  assert.equal(await run(() => document.querySelectorAll('.us-topbar button').length), 1);
  assert(await run(() => Boolean(document.querySelector('.us-profile-button :is(img, .avatar-chip-fallback)'))));
  await click('Open profile and settings', '.us-topbar button');
  await until(() => document.querySelector('.settings-section-nav [aria-pressed="true"]')?.textContent.trim() === 'Account');
  await touchSwipe('.settings-body', -115, 9);
  await until(() => document.querySelector('.settings-section-nav [aria-pressed="true"]')?.textContent.trim() === 'Appearance');
  await click('Device', '.settings-section-nav button');
  await until(() => Boolean(document.querySelector('.settings-body [role="switch"][aria-label="Notifications"]')));
  await androidBack();
  await until(() => !document.querySelector('[aria-label="Settings"]'));
  assert.equal(await run(() => document.querySelectorAll('.us-moments button, .us-inline-heading button').length), 0);
  assert.equal(await run(() => document.querySelectorAll('.us-dashboard > .us-activity, #us-home-recent').length), 0);
  const homeCardDetails = await run(() => ({
    headings: [...document.querySelectorAll('.us-dashboard h2')].map((heading) => heading.textContent.trim()),
    radii: [...new Set([...document.querySelectorAll('.us-dashboard .us-card')].map((card) => getComputedStyle(card).borderRadius))],
    obsolete: document.querySelectorAll('.us-status-summary, .us-highlight, [aria-label="Open Connection"], [aria-label="New love line"]').length
  }));
  for (const heading of ['Connection', 'Today’s check-ins', 'Daily Moments', 'Plans & Memories', 'Love Letters']) {
    assert.equal(homeCardDetails.headings.filter((value) => value === heading).length, 1, heading);
  }
  assert.deepEqual(homeCardDetails.radii, ['16px']);
  assert.equal(homeCardDetails.obsolete, 0);
  assert.equal(homeCardDetails.headings.includes('Today’s question'), false);
  assert.equal(homeCardDetails.headings.includes('Love notes'), false);
  const duplicateControls = await run(() => {
    const action = document.querySelector('.us-greeting')?.textContent.trim();
    const repeatsGreeting = (action === 'Send good night' || action === 'Send morning note') &&
      [...document.querySelectorAll('[data-tile="quickNotes"] button')].some((button) => (
        button.textContent.trim().startsWith(action === 'Send good night' ? 'Good night ' : 'Good morning ')
      ));
    return {
      repeatsGreeting,
      photoCalendar: [...document.querySelectorAll('[data-tile="specialDays"] button')].some((button) => button.textContent.trim() === 'Photo calendar')
    };
  });
  assert.deepEqual(duplicateControls, { repeatsGreeting: false, photoCalendar: false });
  for (const title of Object.keys(inlineDestinations)) {
    await showInline(title);
    assert.equal(await run(() => document.querySelector('.us-feature-header')), null);
    await run((id) => document.getElementById(id).scrollIntoView({ block: 'start' }), inlineDestinations[title]);
    await shot(inlineShots[title]);
    if (title === 'Plans & Memories') {
      await until(() => document.querySelectorAll('#us-inline-plans [data-tile]').length === 2);
      await run(() => document.querySelector('[data-tile="bucket"]').scrollIntoView({ block: 'start' }));
      await shot('06b-bucket-list');
    }
  }
  const categoryTrigger = 'Category for new bucket item';
  const categorySheet = '.tray-panel[aria-label="Bucket category"]';
  await click(categoryTrigger);
  await until((sheet) => document.activeElement?.matches(`${sheet} [aria-selected="true"]`), categorySheet);
  assert.deepEqual(await run((sheet) => [...document.querySelectorAll(`${sheet} [role="option"]`)].map((option) => ({
    label: option.textContent.trim(),
    selected: option.getAttribute('aria-selected'),
    check: Boolean(option.querySelector('.tray-choice-mark svg'))
  })), categorySheet), [
    { label: 'Date', selected: 'true', check: true },
    { label: 'Travel', selected: 'false', check: false },
    { label: 'Cozy', selected: 'false', check: false },
    { label: 'Milestone', selected: 'false', check: false }
  ]);
  await shot('35-bucket-tray-light');
  await run(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })));
  await until(() => document.activeElement?.textContent.trim() === 'Travel');
  await click('Travel', `${categorySheet} button`);
  await until((label) => document.activeElement?.getAttribute('aria-label') === label &&
    document.activeElement.textContent.trim() === 'Travel', categoryTrigger);
  await click(categoryTrigger);
  await click('Date', `${categorySheet} button`);

  await click(categoryTrigger);
  await delay(300);
  const grip = await run((sheet) => {
    const bounds = document.querySelector(`${sheet} .tray-grip`).getBoundingClientRect();
    return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  }, categorySheet);
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', ...grip, button: 'left', buttons: 1, clickCount: 1 });
  for (const offset of [20, 55, 103]) {
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: grip.x, y: grip.y + offset, buttons: 1 });
    await delay(30);
  }
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: grip.x, y: grip.y + 103, button: 'left', clickCount: 1 });
  await until((sheet) => !document.querySelector(sheet), categorySheet);
  console.log('Bucket tray selection, keyboard navigation, focus return, and drag dismissal passed');

  console.log('Focused destinations, inline content and unique shortcuts passed', durations);
  await open('Direct Signal');
  const signalSheet = '.direct-signal-sheet';
  await until((sheet) => document.querySelector(sheet)?.dataset.expanded === 'false' && Boolean(document.querySelector('.us-dashboard')), signalSheet);
  await shot('47-direct-signal-tray');
  await delay(250);
  const signalGrip = await run((sheet) => {
    const rect = document.querySelector(`${sheet} .us-feature-tray-header h2`).getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }, signalSheet);
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', ...signalGrip, button: 'left', buttons: 1, clickCount: 1 });
  for (const dy of [20, 55, 105]) {
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: signalGrip.x, y: signalGrip.y - dy, buttons: 1 });
    await delay(30);
  }
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: signalGrip.x, y: signalGrip.y - 105, button: 'left', clickCount: 1 });
  await until((sheet) => {
    const panel = document.querySelector(sheet);
    return panel?.dataset.expanded === 'true' && panel.getBoundingClientRect().height === innerHeight;
  }, signalSheet);
  await click('Collapse Direct Signal', `${signalSheet} button`);

  await until((sheet) => document.querySelector(sheet)?.dataset.expanded === 'false', signalSheet);
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await click('Expand Direct Signal', `${signalSheet} button`);
  await until((sheet) => {
    const panel = document.querySelector(sheet);
    return panel.dataset.expanded === 'true' && panel.getBoundingClientRect().height === innerHeight &&
      getComputedStyle(panel).transitionDuration === '0s';
  }, signalSheet);
  await click('Collapse Direct Signal', `${signalSheet} button`);
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

  const modeControls = `${signalSheet} [aria-label="Alarm mode"] button`;
  const previousMode = await run((selector) => document.querySelector(`${selector}[aria-pressed="true"]`).textContent.trim(), modeControls);
  await click('Vibrate', modeControls);
  const signalDraft = 'Isolated Direct Signal test';
  const signalInput = `${signalSheet} input`;
  await enter(signalInput, signalDraft);
  try {
    await offline();
    await until(() => !navigator.onLine);
    await click('Buzz', `${signalSheet} button`);
    await until(() => document.querySelector('.tray-panel[role="alertdialog"]')?.innerText.includes('ring your partner'));
    await androidBack();
    await until(() => !document.querySelector('.tray-panel[role="alertdialog"]'));
    assert.equal(await run((selector) => document.querySelector(selector)?.value, signalInput), signalDraft);
    await online();
    await until(async () => {
      const { NetworkMonitor } = await import('/src/services/offline/index.js');
      return NetworkMonitor.getSnapshot().online;
    });
    await click('Buzz', `${signalSheet} button`);
    await until(async (message) => {
      const { getCachedCoupleState } = await import('/src/services/firestore.js');
      const alarm = getCachedCoupleState().activeAlarm;
      return alarm?.message === message && alarm.mode === 'vibrate';
    }, signalDraft);
  } finally {
    await online();
    await run(async () => (await import('/src/services/firestore.js')).clearCoupleAlarm());
  }
  await click(previousMode, modeControls);
  await run(() => history.back());
  await home();
  await run(() => history.forward());
  await heading('Direct Signal');
  await until((sheet) => document.querySelector(sheet)?.dataset.expanded === 'false', signalSheet);
  await back();
  console.log('Direct Signal tray, swipe expansion, alarm delivery, offline draft, and Back passed');

  await open('Soundtrack');
  const soundtrack = '.soundtrack-sheet';
  await until((sheet) => document.querySelector(sheet)?.dataset.expanded === 'false' && Boolean(document.querySelector('.us-dashboard')), soundtrack);
  assert.equal(await run((sheet) => document.querySelector(`${sheet} [aria-label="Back to Us"]`), soundtrack), null);
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: 10, y: 10, button: 'left', clickCount: 1 });
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 10, y: 10, button: 'left', clickCount: 1 });
  await home();
  await open('Soundtrack');
  await click('Expand Soundtrack', `${soundtrack} button`);
  await until((sheet) => {
    const panel = document.querySelector(sheet);
    return panel?.dataset.expanded === 'true' && panel.getBoundingClientRect().height === innerHeight;
  }, soundtrack);
  await shot('41-soundtrack-full-screen');
  await click('Collapse Soundtrack', `${soundtrack} button`);
  await click(await run((sheet) => document.querySelector(`${sheet} .soundtrack-primary`).textContent.trim(), soundtrack), `${soundtrack} button`);
  await enter('#soundtrack-url', 'invalid');
  await click('Share song', '.song-picker-sheet button');
  await until(() => document.querySelector('.song-picker-message')?.textContent === 'Enter a valid song link.');
  await run(() => {
    const input = document.querySelector('#soundtrack-url');
    input.select();
  });
  await cdp('Input.insertText', { text: 'https://youtu.be/dQw4w9WgXcQ' });
  await enter('#soundtrack-title', 'Our soundtrack');
  await until(() => document.querySelector('.song-picker-preview strong')?.textContent === 'Our soundtrack');
  await shot('42-song-picker');
  await offline();
  await until(() => !navigator.onLine);
  await click('Share song', '.song-picker-sheet button');
  await until(() => Boolean(document.querySelector('.tray-panel[role="alertdialog"]')));
  await androidBack();
  await until(() => !document.querySelector('.tray-panel[role="alertdialog"]'));
  assert.equal(await run(() => document.querySelector('#soundtrack-title')?.value), 'Our soundtrack');
  await online();
  await until(() => navigator.onLine);
  await click('Share song', '.song-picker-sheet button');
  const ownSong = '.soundtrack-note[data-owner="self"]';
  const partnerSong = '.soundtrack-note[data-owner="partner"]';
  const songTitle = (selector, title) => until((selector, title) =>
    document.querySelector(`${selector} .soundtrack-track-title`)?.textContent === title, selector, title);
  await songTitle(ownSong, 'Our soundtrack');
  await until(() => !document.querySelector('.song-picker-sheet'));
  await click('Play Our soundtrack', `${ownSong} button`);
  await until(() => document.querySelector('.soundtrack-player')?.src.includes('youtube-nocookie.com/embed/dQw4w9WgXcQ'));
  await click('Expand Soundtrack', `${soundtrack} button`);
  assert(await run(() => Boolean(document.querySelector('.soundtrack-sheet[data-expanded="true"] .soundtrack-player'))));
  await click('Hide player', `${soundtrack} button`);
  await until(() => !document.querySelector('.soundtrack-player'));
  await back();
  const readRole = async () => run(async () => (await import('/src/utils/identityPersistence.js')).readIdentitySync().me);
  const originalRole = await readRole();
  const switchRole = async (role) => {
    await click('Open profile and settings', '.us-topbar button');
    await until(() => Boolean(document.querySelector('.settings-body [aria-label="Switch profile"]')));
    await click('Switch profile', '.settings-body button');
    const profileSheet = '[aria-label="Switch device profile"] .tray-body button';
    await until((selector) => document.querySelectorAll(selector).length === 2, profileSheet);
    assert(await run((selector, index) => {
      const button = document.querySelectorAll(selector)[index];
      button?.click();
      return Boolean(button);
    }, profileSheet, role === 'anuj' ? 0 : 1));
    await until(() => !document.querySelector('[aria-label="Switch device profile"]'));
    assert.equal(await readRole(), role);
  };
  const shareCurrentSong = async (title, link) => {
    assert(await run(() => {
      const button = document.querySelector('.soundtrack-content > .soundtrack-primary');
      button?.click();
      return Boolean(button);
    }));
    await enter('#soundtrack-url', link);
    await enter('#soundtrack-title', title);
    await click('Share song', '.song-picker-sheet button');
    await until(() => !document.querySelector('.song-picker-sheet'));
    await songTitle(ownSong, title);
  };

  await switchRole(originalRole === 'anuj' ? 'anvesha' : 'anuj');
  await open('Soundtrack');
  await songTitle(partnerSong, 'Our soundtrack');
  await shareCurrentSong('An evening together', 'https://youtu.be/CvFH_6DNRCY');
  await songTitle(partnerSong, 'Our soundtrack');
  await back();

  await switchRole(originalRole);
  await open('Soundtrack');
  await songTitle(ownSong, 'Our soundtrack');
  await songTitle(partnerSong, 'An evening together');
  await shareCurrentSong('A song for you', 'https://youtu.be/dQw4w9WgXcQ');
  await songTitle(partnerSong, 'An evening together');
  await shot('40-soundtrack-tray');
  await back();
  console.log('Soundtrack dismissal, expansion, playback, offline draft recovery, and both partner slots passed');

  await open('Soundtrack');
  await run(() => history.back());
  await home();
  await shot('09-browser-back');
  await run(() => history.forward());
  await heading('Soundtrack');
  await androidBack();
  await home();
  await showInline('Plans & Memories');
  await enter('input[placeholder="Add milestone…"]', 'Draft milestone');
  await click('Pick upcoming special date', '.us-panel button');
  const dateSheet = '.tray-panel[aria-label="Pick upcoming special date"]';
  await until((sheet) => Boolean(document.querySelector(sheet)), dateSheet);
  await shot('36-date-tray');
  const previousMonth = await run((sheet) => document.querySelector(`${sheet} [role="group"]`).getAttribute('aria-label'), dateSheet);
  await click('Next month', `${dateSheet} button`);
  assert.notEqual(await run((sheet) => document.querySelector(`${sheet} [role="group"]`).getAttribute('aria-label'), dateSheet), previousMonth);
  await click('Today', `${dateSheet} button`);
  assert.equal(await run((sheet) => document.querySelector(`${sheet} [aria-current="date"]`)?.getAttribute('aria-pressed'), dateSheet), 'true');
  await androidBack();
  await until((sheet) => !document.querySelector(sheet), dateSheet);
  await home();
  await enter('input[placeholder="Add a shared plan…"]', `Isolated offline plan ${stamp}`);
  await open('Soundtrack');
  await back();
  await showInline('Plans & Memories');
  await until(() => document.querySelector('input[placeholder="Add milestone…"]')?.value === 'Draft milestone');
  await open('Soundtrack');
  await back();
  const connectionHistoryLength = await run(() => history.length);
  const pingGroup = '[aria-label="Send a connection message"]';
  await until((selector) => {
    const icons = [...document.querySelectorAll(`${selector} button img`)];
    return icons.length === 4 && icons.every((icon) => icon.complete && icon.naturalWidth === 96);
  }, pingGroup);
  await click('Hug', `${pingGroup} button`);
  await until(() => document.querySelector('.us-thread-message[data-outgoing=true] p')?.textContent === 'Hug 🫂');
  assert.equal(await run(() => [...document.querySelectorAll('button')].some((button) => button.textContent.includes('sent Hug'))), false);
  if (screenshotDir) {
    await until(() => !document.querySelector('.us-experience [role="status"]')?.textContent.includes('Sent to'));
    await until(() => !document.querySelector('canvas[style*="pointer-events: none"]'));
  }
  await run(() => document.querySelector('[data-tile="mood"]').scrollIntoView({ block: 'start' }));
  await shot('02-connection');
  await click('Change your mood');
  await until(() => Boolean(document.querySelector('[role="listbox"][aria-label="Your mood"]')));
  const mood = await run(() => {
    const choice = document.querySelector('[role="listbox"][aria-label="Your mood"] [role="option"][aria-selected="false"]');
    if (!choice) throw Error('Another mood is unavailable');
    choice.click();
    return choice.textContent.trim();
  });
  await until((mood) => document.querySelector('[aria-label="Change your mood"]')?.textContent.trim() === mood, mood);
  await until(() => !document.querySelector('[aria-label="Your mood"][role="dialog"]'));
  await click('Change your mood');
  const customMood = `Feeling close ${String(stamp).slice(-6)}`;
  await enter('#us-custom-mood', customMood);
  await shot('12-mood-picker');
  await click('Save & select', '.us-mood-picker button');
  await until((value) => document.querySelector('[aria-label="Change your mood"]')?.textContent.trim() === value, customMood);
  await until(() => !document.querySelector('[aria-label="Your mood"][role="dialog"]'));
  await open('Soundtrack');
  await back();
  await until((value) => document.querySelector('[aria-label="Change your mood"]')?.textContent.trim() === value, customMood);
  await click('Change your mood');
  await click(mood, '.us-mood-picker [role="option"]');
  await until(() => !document.querySelector('[aria-label="Your mood"][role="dialog"]'));
  await click('Change your mood');
  await click('Manage saved moods', '.us-mood-picker button');
  await click(`Remove ${customMood}`, '.us-mood-picker button');
  await until((value) => ![...document.querySelectorAll('.us-mood-picker [role="option"]')].some((choice) => choice.textContent.trim() === value), customMood);
  await androidBack();
  await until(() => !document.querySelector('[aria-label="Your mood"][role="dialog"]'));
  assert.equal(await run(() => history.length), connectionHistoryLength);
  assert.equal(await run(() => Boolean(document.querySelector('.us-feature-header'))), false);
  await click('Open profile and settings');
  await until(() => Boolean(document.querySelector('[aria-label="Settings"]')));
  await click('Appearance', '.settings-section-nav button');
  await click('Customize', '[aria-label="Settings"] button');
  await until(() => Boolean(document.querySelector('[aria-label="Reorder Us sections"]')));
  assert.equal(await run(() => document.querySelectorAll('[aria-label="Reorder Us sections"] > li').length), 3);
  await click('Done');
  await home();
  console.log('Clay ping icons, the thread preview, and custom mood selection and removal passed');
  await open('Soundtrack');
  await back();
  await open('Whisper Chat');
  const whisperTray = '.whisper-tray';
  assert(await run((sheet) => {
    const pane = document.querySelector(sheet);
    return pane?.dataset.expanded === 'false' && !pane.querySelector('iframe, #soundtrack-url, .soundtrack-track');
  }, whisperTray), 'Whisper starts as a messages-only tray');
  await delay(320);
  const chatGrip = await run((sheet) => {
    const rect = document.querySelector(`${sheet} .tray-grip`).getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }, whisperTray);
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', ...chatGrip, button: 'left', buttons: 1, clickCount: 1 });
  for (const dy of [20, 55, 105]) {
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: chatGrip.x, y: chatGrip.y - dy, buttons: 1 });
    await delay(30);
  }
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: chatGrip.x, y: chatGrip.y - 105, button: 'left', clickCount: 1 });
  await until((sheet) => document.querySelector(sheet)?.dataset.expanded === 'true', whisperTray);
  await run(() => document.querySelector('.whisper-profile-trigger').click());
  await until(() => Boolean(document.querySelector('.whisper-profile')));
  await shot('43-whisper-profile');
  await click('Chat retention', '.whisper-profile button');
  await until(() => document.querySelector('[role="listbox"][aria-label="Chat retention"] [aria-selected="true"]')?.textContent.trim());
  await androidBack();
  await until(() => !document.querySelector('.tray-panel[aria-label="Chat retention"]'));
  assert(await run(() => Boolean(document.querySelector('.whisper-profile'))));
  const muteState = await run(() => document.querySelector('.whisper-profile [role="switch"]').getAttribute('aria-checked'));
  await click('Mute chat alerts', '.whisper-profile button');
  await until((value) => document.querySelector('.whisper-profile [role="switch"]').getAttribute('aria-checked') !== value, muteState);
  await click('Mute chat alerts', '.whisper-profile button');
  await until((value) => document.querySelector('.whisper-profile [role="switch"]').getAttribute('aria-checked') === value, muteState);
  await click('Back to chat', '.whisper-profile button');
  await until(() => !document.querySelector('.whisper-profile'));
  await shot('44-whisper-full-screen');
  await click('Collapse Whisper chat', '.whisper-tray button');
  await offline();
  await until(() => !navigator.onLine);
  const message = `Isolated offline whisper ${stamp}`;
  await enter('input[placeholder^="Message "]', message);
  await click('Send whisper');
  await until((message) => document.querySelector('[aria-label="Whisper chat"]')?.innerText.includes(message), message);
  await shot('45-whisper-tray');
  await androidBack();
  await home();
  await showInline('Plans & Memories');
  const plan = `Isolated offline plan ${stamp}`;
  await until(() => Boolean(document.querySelector('input[placeholder="Add a shared plan…"]')));
  assert.equal(await run(() => document.querySelector('input[placeholder="Add a shared plan…"]').value), plan);
  await run(() => document.querySelector('input[placeholder="Add a shared plan…"]').form.requestSubmit());
  await until((plan) => document.querySelector('[data-tile="bucket"]')?.innerText.includes(plan), plan);
  await open('Soundtrack');
  await back();
  await showInline('Plans & Memories');
  await until((plan) => document.querySelector('[data-tile="bucket"]')?.innerText.includes(plan), plan);
  await open('Whisper Chat');
  await until((message) => document.querySelector('[aria-label="Whisper chat"]')?.innerText.includes(message), message);
  await back();
  await online();
  await click('Daily Check-in', '.us-actions button');
  await until(() => Boolean(document.querySelector('.daily-dashboard')));
  const dailyHeader = '.daily-topbar';
  assert.equal(await run((selector) => document.querySelectorAll(`${selector} button`).length, dailyHeader), 1);
  const fixtureAvatar = '/icons/premium/mood.webp';
  const previousAvatar = await run(async (avatarUrl) => {
    const { getCachedCoupleState, updatePartnerProfile } = await import('/src/services/firestore.js');
    const { readIdentitySync } = await import('/src/utils/identityPersistence.js');
    const me = readIdentitySync().me || 'anuj';
    const previous = getCachedCoupleState().profiles?.[me]?.avatarUrl ?? null;
    await updatePartnerProfile(me, { avatarUrl });
    return { me, avatarUrl: previous };
  }, fixtureAvatar);
  try {
    await until((src) => {
      const avatar = document.querySelector('.daily-profile-button img');
      return avatar?.getAttribute('src') === src && avatar.naturalWidth > 0;
    }, fixtureAvatar);
    await click('Open profile and settings', '.daily-topbar button');
    await until(() => Boolean(document.querySelector('[aria-label="Settings"]')));
    await androidBack();
    await until(() => !document.querySelector('[aria-label="Settings"]'));
    await click('Us', 'nav[aria-label="Primary navigation"] button');
    await home();
    await until((src) => {
      const avatar = document.querySelector('.us-profile-button img');
      return avatar?.getAttribute('src') === src && avatar.naturalWidth > 0;
    }, fixtureAvatar);
    await shot('46-us-profile-header');
    await click('Daily', 'nav[aria-label="Primary navigation"] button');
    await until(() => Boolean(document.querySelector('.daily-dashboard')));
  } finally {
    await run(async ({ me, avatarUrl }) => {
      const { updatePartnerProfile } = await import('/src/services/firestore.js');
      await updatePartnerProfile(me, { avatarUrl });
    }, previousAvatar);
  }
  await until((src) => document.querySelector('.daily-profile-button img')?.getAttribute('src') !== src, fixtureAvatar);
  await shot('13-daily');
  const originalMonth = await run(() => document.querySelector('.daily-calendar-month-label').textContent.trim());
  await click('Next month', '.daily-calendar button');
  await until((month) => document.querySelector('.daily-calendar-month-label')?.textContent.trim() !== month, originalMonth);
  const selectedDay = await run(() => {
    const day = [...document.querySelectorAll('.daily-calendar button[aria-pressed="false"]')]
      .find((button) => !button.querySelector('img, [title]'));
    day.click();
    return day.getAttribute('aria-label');
  });
  await until((day) => document.querySelector('.daily-calendar button[aria-pressed="true"]')?.getAttribute('aria-label') === day, selectedDay);
  assert.equal(await run(() => document.querySelector('.daily-calendar-status').textContent.trim()), 'No photo yet');
  await click('Previous month', '.daily-calendar button');
  await until((month) => document.querySelector('.daily-calendar-month-label')?.textContent.trim() === month, originalMonth);
  await run(() => {
    document.querySelector('.daily-calendar [aria-current="date"]')?.click();
    document.querySelector('.daily-calendar').scrollIntoView({ block: 'start' });
  });
  await shot('14-daily-calendar');
  const captureLabel = await run(() => document.querySelector('.daily-capture-button').textContent.trim());
  await click(captureLabel, '.daily-hero button');
  await until(() => Boolean(document.querySelector('[aria-label="Close camera"]')));
  await click('Close camera');
  await until(() => !document.querySelector('[aria-label="Close camera"]'));
  await click('Us', 'nav[aria-label="Primary navigation"] button');
  await home();
  assert.equal(await run(() => document.querySelector('nav[aria-label="Primary navigation"] [aria-current="page"]')?.textContent.trim()), 'Us');
  console.log('Browser and Android bridge back, editor precedence, drafts, global tabs and offline persistence passed');
  for (const width of [320, 360, 375, 390, 412, 430, 768, 1280]) {
    await metric(width, width >= 768 ? 960 : 844);
    const verify = async (screen) => {
      const result = await run(() => {
        const section = document.querySelector('.us-experience');
        const lists = [...section.querySelectorAll('.us-dashboard, .us-topbar-inner, .us-hero, .us-actions, .us-actions button, .us-hero-connection, .us-thread-message, .us-ping-action, .us-panel')];
        lists.push(...document.querySelectorAll('.us-feature-tray, .whisper-tray'));
        return { width: document.documentElement.clientWidth, overflow: lists.filter(el=>el.scrollWidth > el.clientWidth + 1).map(el=>el.dataset.tile || el.className) };
      });
      assert.equal(result.width, width, screen);
      assert.deepEqual(result.overflow, [], `${screen} at ${width}px`);
    };
    await verify('dashboard');
    for (const title of navigation) {
      await open(title);
      await verify(title);
      await back();
    }
    for (const title of Object.keys(inlineDestinations)) {
      await showInline(title);
      await verify(title);
      }
    await click('Daily', 'nav[aria-label="Primary navigation"] button');
    await until(() => Boolean(document.querySelector('.daily-dashboard')));
    const dailyOverflow = await run(() => {
      const daily = document.querySelector('.daily-experience');
      const items = [daily, ...daily.querySelectorAll('.daily-dashboard, .daily-card, .daily-topbar-inner, .daily-capture-row')];
      return items.filter((item) => item.scrollWidth > item.clientWidth + 1).map((item) => item.className);
    });
    assert.deepEqual(dailyOverflow, [], `Daily at ${width}px`);
    await click('Us', 'nav[aria-label="Primary navigation"] button');
    await home();
    console.log(`${width}px passed Us and Daily overflow checks`);
  }
  await metric(390);
  await run(() => document.querySelector('.us-dashboard').closest('[data-scroll-container]')?.scrollTo(0, 0));
  const settingsNav = '.settings-section-nav button';
  const settingsIcons = new Set();
  const checkSettingsIcons = async () => {
    await until(() => {
      const icons = [...document.querySelectorAll('.settings-experience .settings-icon')];
      return icons.length >= 4 && icons.every((icon) => icon.complete && icon.naturalWidth === 112 && icon.src.startsWith('data:image/webp'));
    });
    for (const icon of await run(() => [...document.querySelectorAll('.settings-experience .settings-icon')].map((image) => image.src))) {
      settingsIcons.add(icon);
    }
  };
  await click('Open profile and settings');
  await until(() => Boolean(document.querySelector('.settings-account-hero')));
  await checkSettingsIcons();
  await run(() => {
    const code = document.querySelector('.settings-pairing-code strong');
    if (code) code.style.visibility = 'hidden';
  });
  await shot('24-settings-account');
  await run(() => {
    const code = document.querySelector('.settings-pairing-code strong');
    if (code) code.style.visibility = '';
  });
  const originalUsername = await run(() => document.querySelector('.settings-form input[placeholder="Username"]').value);
  await run(() => document.querySelector('.settings-form input[placeholder="Username"]').select());
  await enter('.settings-form input[placeholder="Username"]', 'ab');
  await click('Save profile', '.settings-form button');
  await until(() => document.querySelector('.settings-form [role="alert"]')?.textContent.includes('at least 3 characters'));
  await run(() => document.querySelector('.settings-form input[placeholder="Username"]').select());
  await enter('.settings-form input[placeholder="Username"]', originalUsername);
  await click('Invite link', '.settings-body button');
  await until(() => Boolean(document.querySelector('.settings-invite input')));
  await click('Hide invite', '.settings-body button');
  await click('Take avatar photo', '.settings-body button');
  await until(() => Boolean(document.querySelector('[aria-label="Close camera"]')));
  await click('Close camera');
  await until(() => !document.querySelector('[aria-label="Close camera"]'));

  await click('Appearance', settingsNav);
  await checkSettingsIcons();
  await shot('25-settings-appearance');
  const wallpaperButtons = '[aria-label="Wallpaper"] button';
  const originalWallpaper = await run(() => document.querySelector('[aria-label="Wallpaper"] [aria-pressed="true"]')?.textContent.trim());
  const newWallpaper = originalWallpaper === 'Ivory' ? 'Charcoal' : 'Ivory';
  await click(newWallpaper, wallpaperButtons);
  await until((name) => document.querySelector('[aria-label="Wallpaper"] [aria-pressed="true"]')?.textContent.trim() === name, newWallpaper);
  if (originalWallpaper) await click(originalWallpaper, wallpaperButtons);

  await click('Device', settingsNav);
  await checkSettingsIcons();
  assert.equal(settingsIcons.size, 12, 'Every custom settings icon should be used');
  await shot('26-settings-device');
  const originalHaptics = await run(() => document.querySelector('[role="switch"][aria-label="Haptic feedback"]').getAttribute('aria-checked'));
  await click('Haptic feedback', '.settings-body button');
  await until((original) => document.querySelector('[role="switch"][aria-label="Haptic feedback"]').getAttribute('aria-checked') !== original, originalHaptics);
  await click('Haptic feedback', '.settings-body button');
  await until((original) => document.querySelector('[role="switch"][aria-label="Haptic feedback"]').getAttribute('aria-checked') === original, originalHaptics);
  await offline();
  await until(() => document.querySelector('.settings-offline[role="status"]')?.innerText.includes('Offline'));
  await click('Account', settingsNav);
  await click('Take avatar photo', '.settings-body button');
  const offlineSheet = '.tray-panel[role="alertdialog"]';
  await until((sheet) => document.querySelector(sheet)?.innerText.includes('upload a new avatar photo'), offlineSheet);
  await androidBack();
  await until((sheet) => !document.querySelector(sheet), offlineSheet);
  assert(await run(() => Boolean(document.querySelector('.settings-experience'))), 'Back should close only the offline tray');
  await online();
  await until(() => navigator.onLine && !document.querySelector('.settings-offline[role="status"]'));

  for (const width of [320, 360, 390, 430, 768, 1280]) {
    await metric(width, width >= 768 ? 960 : 844);
    for (const section of ['Account', 'Appearance', 'Device']) {
      await click(section, settingsNav);
      const overflow = await run(() => [...document.querySelectorAll('.settings-body, .settings-card, .settings-section-nav')]
        .filter((element) => element.scrollWidth > element.clientWidth + 1).map((element) => element.className));
      assert.deepEqual(overflow, [], `Settings ${section} at ${width}px`);
    }
  }
  await metric(390);
  await click('Close settings');
  await until(() => !document.querySelector('[aria-label="Settings"]'));
  console.log('Settings sections, 12 custom icons, validation, wallpaper selection, haptics, offline status, and responsive layout passed');
  await click('Open profile and settings');
  await click('Switch profile', '.settings-body button');
  await until(() => Boolean(document.querySelector('.tray-panel[aria-label="Switch device profile"]')));
  await androidBack();
  await until(() => !document.querySelector('.tray-panel[aria-label="Switch device profile"]'));

  await run(() => {
    const dock = document.querySelector('nav[aria-label="Primary navigation"]');
    const touch = (clientY) => new Touch({ identifier: 1, target: dock, clientY });
    dock.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(790)], bubbles: true }));
    dock.dispatchEvent(new TouchEvent('touchend', { changedTouches: [touch(700)], bubbles: true }));
  });
  await until(() => Boolean(document.querySelector('.tray-panel[aria-label="Quick actions"] .tray-grip')));
  await shot('37-quick-actions-tray');
  await click('Close quick actions');
  await until(() => !document.querySelector('.tray-panel[aria-label="Quick actions"]'));
  console.log('Quick actions, profile switching, and layered offline tray dismissal passed');


  const openDeviceSettings = async () => {
    await click('Open profile and settings');
    await until(() => Boolean(document.querySelector('.settings-section-nav')));
    await click('Device', settingsNav);
  };
  const dismissPinEnrollment = async () => {
    await until(() => !document.querySelector('.app-lock-experience') || Boolean(document.querySelector('.app-lock-experience[data-stage="bio-offer"]')));
    if (await run(() => Boolean(document.querySelector('.app-lock-experience[data-stage="bio-offer"]')))) {
      await click('Skip for now', '.app-lock-enrollment button');
      await until(() => !document.querySelector('.app-lock-experience'));
    }
  };
  await openDeviceSettings();
  await click('Lock now', '.settings-body button');
  await pinStage('unlock');
  await shot('29-app-lock-light');
  await tapPin('12');
  await click('Delete digit', '.app-lock-keypad button');
  await until(() => document.querySelector('.app-lock-progress')?.getAttribute('aria-label') === '1 of 4 digits entered');
  await click('Delete digit', '.app-lock-keypad button');
  await tapPin('0000');
  await until(() => document.querySelector('.app-lock-status')?.textContent === 'Incorrect PIN');
  await click('Change PIN', '.app-lock-footer button');
  await pinStage('verify-old');
  await click('Cancel', '.app-lock-footer button');
  await pinStage('unlock');
  for (const width of [320, 360, 390, 430, 768, 1280]) {
    await metric(width, width === 320 ? 568 : width >= 768 ? 960 : 844);
    await checkFullScreenLock();
    assert.equal(await run(() => [...document.querySelectorAll('.app-lock-experience, .app-lock-keypad')]
      .some((element) => element.scrollWidth > element.clientWidth + 1)), false, `App lock at ${width}px`);
  }
  await metric(844, 390);
  await checkFullScreenLock();
  assert(await run(() => {
    const screen = document.querySelector('.app-lock-experience');
    const heading = screen.querySelector('.app-lock-heading').getBoundingClientRect();
    const keypad = screen.querySelector('.app-lock-keypad').getBoundingClientRect();
    return heading.right < keypad.left && screen.scrollHeight === screen.clientHeight;
  }), 'Lock keypad should remain visible in landscape');
  await shot('39-app-lock-landscape');
  await metric(390);
  for (const digit of fixturePin) {
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: digit });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: digit });
  }
  await until(() => !document.querySelector('.app-lock-experience'));

  await openDeviceSettings();
  await click('Change PIN', '.settings-body button');
  await pinStage('verify-old');
  await tapPin(fixturePin);
  await pinStage('setup');
  await shot('31-app-lock-change');
  await tapPin(fixturePin);
  await pinStage('confirm');
  await tapPin('2468');
  await pinStage('setup');
  await until(() => document.querySelector('.app-lock-status')?.textContent.includes('did not match'));
  const changedPin = '2468';
  await tapPin(changedPin);
  await pinStage('confirm');
  await tapPin(changedPin);
  await dismissPinEnrollment();
  console.log('App lock keypad, masked entry, PIN validation, setup, change PIN, and responsive layout passed');

  const changeTheme = async (label, id, preview) => {
    await click('Open profile and settings');
    await until(() => Boolean(document.querySelector('.settings-section-nav')));
    await click('Appearance', settingsNav);
    await until(() => Boolean(document.querySelector('[aria-label="App theme"]')));
    await click(label, '[aria-label="App theme"] button');
    await until((id) => document.documentElement.dataset.theme === id, id);
    if (preview) await shot(preview);
    await androidBack();
    await until(() => !document.querySelector('[aria-label="Settings"]'));
  };
  await changeTheme('Charcoal', 'dark', '27-settings-dark');
  await openDeviceSettings();
  await click('Lock now', '.settings-body button');
  await pinStage('unlock');
  await checkFullScreenLock();
  await shot('30-app-lock-dark');
  await tapPin(changedPin);
  await until(() => !document.querySelector('.app-lock-experience'));
  await openDeviceSettings();
  await click('Change PIN', '.settings-body button');
  await pinStage('verify-old');
  await tapPin(changedPin);
  await pinStage('setup');
  await tapPin(fixturePin);
  await pinStage('confirm');
  await tapPin(fixturePin);
  await dismissPinEnrollment();
  await shot('10-midnight-dashboard');
  await click('Daily', 'nav[aria-label="Primary navigation"] button');
  await until(() => Boolean(document.querySelector('.daily-dashboard')));
  await shot('15-daily-charcoal');
  await click('Us', 'nav[aria-label="Primary navigation"] button');
  await home();
  await changeTheme('Ivory', 'light');
  await metric(320);
  await shot('11-dashboard-320');
  await until(() => {
    const icons = [...document.querySelectorAll('nav[aria-label="Primary navigation"] img.premium-icon')];
    return icons.length === 4 && icons.every((icon) => icon.complete && icon.naturalWidth === 96);
  });
  await metric(390);
  await click('Study', 'nav[aria-label="Primary navigation"] button');
  await until(() => Boolean(document.querySelector('.study-dashboard-hero')));
  const studyNav = '.study-section-nav button';
  const studyButtons = '.study-experience button';
  const checkStudyNavIcons = (selector) => until((selector) => {
    const icons = [...document.querySelectorAll(`${selector} img.study-nav-icon`)];
    return icons.length === 3 && new Set(icons.map((icon) => icon.src)).size === 3 &&
      icons.every((icon) => icon.complete && icon.naturalWidth === 112 && icon.src.startsWith('data:image/webp') && icon.alt === '');
  }, selector);
  assert.deepEqual(await run((selector) => [...document.querySelectorAll(selector)].map((button) => button.textContent.trim()), studyNav),
    ['Dashboard', 'Focus', 'Practice']);
  await checkStudyNavIcons('.study-section-nav');
  await touchSwipe('.study-section-nav', -118, 6);
  await until(() => document.querySelector('.study-section-nav [aria-pressed="true"]')?.textContent.trim() === 'Focus');
  await touchSwipe('.study-section-nav', 118, 6);
  await until(() => document.querySelector('.study-section-nav [aria-pressed="true"]')?.textContent.trim() === 'Dashboard');

  assert.equal(await run(() => [...document.querySelectorAll('.study-activity-week li')]
    .filter((day) => day.getClientRects().length).length), 7);
  assert.equal(await run(() => document.querySelector('.study-activity-history').open), false);
  const pendingBefore = await run(() => document.querySelector('.study-dashboard-task-count').textContent);
  await shot('16-study-dashboard');
  await click('Open focus timer', studyButtons);
  await click('Custom focus duration', '.study-focus-timer button');
  const durationSheet = '.tray-panel[aria-label="Custom focus duration"]';
  await metric(320, 420);
  await delay(300);
  assert(await run((sheet) => {
    const panel = document.querySelector(sheet);
    const body = panel.querySelector('.tray-body');
    return panel.getBoundingClientRect().bottom <= innerHeight + 1 &&
      body.scrollHeight > body.clientHeight && body.scrollWidth === body.clientWidth;
  }, durationSheet), 'Long picker options should scroll on a short screen');
  await run(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  await until((sheet) => !document.querySelector(sheet), durationSheet);
  await metric(390);
  await click('25 min', '.study-timer-presets button');
  assert.equal(await run(() => document.querySelectorAll('.study-workspace details[open], .study-experience [role="dialog"]').length), 0);
  await shot('17-study-focus');
  await click('15 min', '.study-timer-presets button');
  await click('Start Focus', '.study-focus-timer button');
  const startingClock = await run(() => document.querySelector('[role="timer"]').textContent.trim());
  await click('Dashboard', studyNav);
  await until(() => document.querySelector('.study-dashboard-action')?.innerText.includes('Return to timer'));
  assert.equal(await run(() => document.querySelector('[role="timer"]').getClientRects().length), 0);
  await until((clock) => document.querySelector('[role="timer"]')?.textContent.trim() !== clock, startingClock);
  await click('Return to timer', studyButtons);
  await click('Pause', '.study-focus-timer button');
  await click('Reset timer', '.study-focus-timer button');
  await click('25 min', '.study-timer-presets button');

  await run(() => [...document.querySelectorAll('.study-disclosure > summary')]
    .find((summary) => summary.textContent.trim() === 'Study music').click());
  await until(() => [...document.querySelectorAll('.study-disclosure[open] button')]
    .some((button) => button.textContent.trim() === 'Add YouTube'));
  await run(() => [...document.querySelectorAll('.study-disclosure > summary')]
    .find((summary) => summary.textContent.trim() === 'Study music').click());
  await run(() => [...document.querySelectorAll('.study-disclosure > summary')]
    .find((summary) => summary.textContent.trim().startsWith('Subjects')).click());
  await until(() => Boolean(document.querySelector('[aria-label="New study subject"]')?.getClientRects().length));

  const studyTask = `Study layout check ${String(stamp).slice(-6)}`;
  await enter('input[placeholder^="Add study task"]', studyTask);
  await click('Add study task', studyButtons);
  await until((title) => document.querySelector('.study-workspace')?.innerText.includes(title), studyTask);
  await click('Dashboard', studyNav);
  await until((title) => document.querySelector('.study-dashboard-task-copy')?.innerText.includes(title), studyTask);
  assert.equal(await run(() => document.querySelector('.study-dashboard-task-count').textContent),
    `${Number.parseInt(pendingBefore, 10) + 1} pending`);
  await run(() => document.querySelector('.study-dashboard-task').click());
  await until(() => document.activeElement?.id === 'study-tasks');
  await run((title) => {
    const row = [...document.querySelectorAll('.study-panel .app-well')]
      .find((item) => item.textContent.includes(title));
    row.querySelector('[aria-label="Delete study task"]').click();
  }, studyTask);
  await until((title) => !document.querySelector('.study-workspace')?.innerText.includes(title), studyTask);
  await run(() => [...document.querySelectorAll('.study-disclosure > summary')]
    .find((summary) => summary.textContent.trim() === 'Reminders').click());
  await until(() => Boolean(document.querySelector('[aria-label="Add study reminder"]')?.getClientRects().length));

  await click('Practice', studyNav);
  await until(() => document.querySelector('#study-shared-tests h2')?.getClientRects().length);
  assert.equal(await run(() => document.querySelector('.study-partner-nav [aria-pressed="true"]').textContent.trim().startsWith('Tests')), true);
  await checkStudyNavIcons('.study-partner-nav');
  await until(() => !document.querySelector('.study-experience > [role="status"]'));
  await shot('18-study-practice');
  await offline();
  await until(() => !navigator.onLine);
  await click('Start quiz', studyButtons);
  await until(() => Boolean(document.querySelector('[aria-label="Quiz answers"] button')));
  await run(() => document.querySelector('[aria-label="Quiz answers"] button').click());
  await click('Next Question →', studyButtons);
  await until(() => Boolean(document.querySelector('[aria-label="Quiz answers"] button:not([disabled])')));
  await online();

  await click('Scores', '.study-partner-nav button');
  await until(() => document.querySelector('#study-shared-tests')?.innerText.includes('Recent quiz scorecard'));
  await click('Make test', '.study-partner-nav button');
  await until(() => document.querySelector('#study-shared-tests [placeholder="Question text…"]')?.getClientRects().length);
  await click('Dashboard', studyNav);
  assert.equal(await run(() => document.querySelector('.study-dashboard-task-count').textContent), pendingBefore);
  await click('Both', '.study-activity-owners button');
  await until(() => document.querySelector('.study-activity-owners [aria-pressed="true"]')?.textContent === 'Both');
  await run(() => document.querySelector('.study-activity-history > summary').click());
  await until(() => Boolean(document.querySelector('.study-activity-history[open] button[title]')));
  await run(() => document.querySelector('.study-activity-history[open] button[title]').click());
  await until(() => !document.querySelector('.study-activity-history').innerText.includes('(Today)'));
  await run(() => document.querySelector('.study-activity-history > summary').click());
  await until(() => !document.querySelector('.study-activity-history').open);
  await run(() => [...document.querySelectorAll('.study-disclosure > summary')]
    .find((summary) => summary.textContent.trim() === 'Learning log').click());
  await until(() => Boolean(document.querySelector('input[placeholder^="What did you learn"]')?.getClientRects().length));
  await click('Study guide', studyButtons);
  await until(() => Boolean(document.querySelector('[aria-label="Close walkthrough"]')));
  await click('Go to step 4');
  await until(() => document.querySelector('#study-activity h2')?.getClientRects().length);
  await click('Go to step 5');
  await until(() => document.querySelector('#study-shared-tests h2')?.getClientRects().length);
  await click('Close walkthrough');
  await until(() => !document.querySelector('[aria-label="Close walkthrough"]'));

  for (const width of [320, 360, 390, 430, 768, 1280]) {
    await metric(width, width >= 768 ? 960 : 844);
    for (const section of ['Dashboard', 'Focus', 'Practice']) {
      await click(section, studyNav);
      const overflow = await run(() => [...document.querySelectorAll('.study-workspace, .study-section-nav, .study-panel, .study-fields, .study-dashboard-task, .study-dashboard-stats, .study-activity-week, .study-partner-nav')]
        .filter((item) => item.getClientRects().length && item.scrollWidth > item.clientWidth + 1).map((item) => item.className));
      assert.deepEqual(overflow, [], `Study ${section} at ${width}px`);
    }
  }
  await metric(390);
  await click('Dashboard', studyNav);
  await changeTheme('Charcoal', 'dark');
  await until(() => Boolean(document.querySelector('.study-dashboard-hero')));
  await checkStudyNavIcons('.study-section-nav');
  await shot('19-study-dark');
  await changeTheme('Ivory', 'light');
  console.log('Custom Study icons, light and dark navigation, inline activity and shared tests, timer, tasks, offline quiz, and guide passed');

  await run(() => {
    const drawText = CanvasRenderingContext2D.prototype.fillText;
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    const random = Math.random;
    window.__testPortraitGlyphs = new Set();
    window.__testPortraitCells = new Set();
    window.__testPortraitImageDraws = 0;
    CanvasRenderingContext2D.prototype.drawImage = function (...args) {
      if (this.canvas.closest('.album-living-portrait')) window.__testPortraitImageDraws++;
      return drawImage.apply(this, args);
    };
    window.__testUsePortraitSeed = (value) => { Math.random = value == null ? random : () => value; };
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      if (this.canvas.closest('.album-living-portrait')) {
        window.__testPortraitGlyphs.add(text);
        window.__testPortraitCells.add(`${args[0]},${args[1]}`);
      }
      return drawText.call(this, text, ...args);
    };
    window.__testUsePortraitSeed(0.01);
  });
  await click('Album', 'nav[aria-label="Primary navigation"] button');
  await until(() => document.querySelector('.album-tile img.is-loaded')?.naturalWidth);
  const albumButtons = '.album-experience button';
  const photoViewer = '.album-viewer button';
  const tileHeights = await run(() => [...document.querySelectorAll('.album-tile')]
    .map((tile) => Math.round(tile.getBoundingClientRect().height)));
  assert(new Set(tileHeights).size > 2, 'Masonry should use several different tile heights');
  assert.equal(await run(() => [...document.querySelectorAll('.album-tile')].every((tile) => tile.children.length === 1 && tile.firstElementChild.matches('.album-tile-media'))), true);
  const firstPortrait = await until(() => document.querySelector('.album-living-portrait canvas[data-rendered]')?.getAttribute('aria-label'));
  await run(() => window.__testUsePortraitSeed(null));
  assert(await run(() => {
    const glyphs = [...window.__testPortraitGlyphs].join('');
    const frame = document.querySelector('.album-living-portrait');
    const style = getComputedStyle(frame);
    const canvas = frame.querySelector('canvas');
    const xPositions = [...window.__testPortraitCells].map((cell) => Number(cell.split(',')[0]));
    return /^[ -~]+$/.test(glyphs) && /[A-Za-z]/.test(glyphs) && /[0-9]/.test(glyphs) && /[#&+]/.test(glyphs) &&
      window.__testPortraitImageDraws === 0 && Math.min(...xPositions) < 8 &&
      Math.max(...xPositions) > canvas.width - 8 && style.borderTopWidth === '0px' &&
      parseFloat(style.borderTopLeftRadius) > 0 && !frame.querySelector('button, a, img') && !frame.innerText.trim();
  }), 'The borderless, rounded portrait should fill both edges with ASCII and have no photo layer');

  const portraitPixels = () => run(() => document.querySelector('.album-living-portrait canvas').toDataURL());
  const initialPixels = await portraitPixels();
  await until((initial) => document.querySelector('.album-living-portrait canvas').toDataURL() !== initial, initialPixels);
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await delay(200);
  const stillPixels = await portraitPixels();
  await delay(340);
  assert.equal(await portraitPixels() === stillPixels, true, 'Reduced motion should keep the ASCII portrait still');
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await until((initial) => document.querySelector('.album-living-portrait canvas').toDataURL() !== initial, stillPixels);
  console.log('Living Portrait fills the canvas with ASCII, animates in view, and respects reduced motion');

  if (screenshotDir && process.env.AGNNU_SMOKE_PORTRAIT_FRAMES === '1') {
    const clip = await run(() => {
      const { left, top, width, height } = document.querySelector('.album-living-portrait').getBoundingClientRect();
      return { x: Math.round(left) - 2, y: Math.round(top) - 2, width: Math.round(width) + 4, height: Math.round(height) + 4, scale: 1 };
    });
    for (let index = 0; index < 24; index++) {
      const { data } = await cdp('Page.captureScreenshot', { format: 'png', clip, captureBeyondViewport: false });
      await writeFile(resolve(screenshotDir, `portrait-frame-${String(index).padStart(2, '0')}.png`), Buffer.from(data, 'base64'));
      await delay(90);
    }
  }

  await run(() => document.querySelector('.album-living-portrait').click());
  assert.equal(await run(() => Boolean(document.querySelector('.album-viewer'))), false);
  await shot('20-album');

  await enter('input[aria-label="Search photos"]', 'warm');
  await until(() => document.querySelectorAll('.album-tile').length === 1 && document.querySelector('.album-tile').getAttribute('aria-label') === 'Warm Glow');
  const tilePoint = await run(() => {
    const tile = document.querySelector('.album-tile');
    tile.scrollIntoView({ block: 'center' });
    const bounds = tile.getBoundingClientRect();
    return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  });
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', ...tilePoint, button: 'left', buttons: 1, clickCount: 1 });
  try {
    await until(() => document.querySelector('.album-photo-details')?.innerText.includes('Stored locally'));
  } finally {
    await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', ...tilePoint, button: 'left', clickCount: 1 });
  }
  await androidBack();
  await until(() => !document.querySelector('.album-photo-details'));
  await click('Close photo', photoViewer);
  await until(() => !document.querySelector('.album-viewer'));
  console.log('Tab swipes, tray title drag, Settings and Study swipe navigation, and Album long-press passed');
  await click('Shuffle photos', albumButtons);
  await until(() => document.querySelector('.album-viewer-title h2')?.textContent === 'Warm Glow');
  await click('Close photo', photoViewer);
  await until(() => !document.querySelector('.album-viewer'));
  await until(() => document.activeElement?.getAttribute('aria-label') === 'Shuffle photos');
  await click('Clear photo search', albumButtons);
  await enter('input[aria-label="Search photos"]', 'no-match-album-check');
  await until(() => document.querySelector('.album-empty')?.innerText.includes('No matching photos'));
  await click('Clear search', '.album-empty button');
  await click('Sort photos', albumButtons);
  await click('Name A–Z', '[role="listbox"][aria-label="Sort photos"] button');
  await until(() => document.querySelector('button[aria-label="Sort photos"]')?.textContent.trim() === 'Name A–Z');
  const sortedTitles = await run(() => [...document.querySelectorAll('.album-tile')].map((tile) => tile.getAttribute('aria-label')));
  assert.deepEqual(sortedTitles, [...sortedTitles].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })));
  await click('Sort photos', albumButtons);
  await until(() => Boolean(document.querySelector('[role="dialog"][aria-label="Sort photos"]')));
  await click('Oldest first', '[role="listbox"][aria-label="Sort photos"] button');
  await until(() => document.querySelector('button[aria-label="Sort photos"]')?.textContent.trim() === 'Oldest first');
  await click('Sort photos', albumButtons);
  await click('Newest first', '[role="listbox"][aria-label="Sort photos"] button');

  const photoTitle = 'Starlight';
  await click(photoTitle, '.album-tile');
  await until((title) => document.querySelector('.album-viewer-title h2')?.textContent === title, photoTitle);
  await until(() => document.querySelector('.album-viewer-stage img')?.naturalWidth);
  assert.equal(await run(() => document.querySelector('.album-viewer [aria-label="Open Living Portrait"]') === null), true);
  await shot('21-album-viewer');
  await click('Next photo', photoViewer);
  await until((title) => document.querySelector('.album-viewer-title h2')?.textContent !== title, photoTitle);
  await click('Previous photo', photoViewer);
  await until((title) => document.querySelector('.album-viewer-title h2')?.textContent === title, photoTitle);
  await click('Photo details', photoViewer);
  await until(() => document.querySelector('.album-photo-details')?.innerText.includes('Stored locally'));
  await androidBack();
  await until(() => !document.querySelector('.album-photo-details'));
  await click('Favorite photo', photoViewer);
  await until(() => Boolean(document.querySelector('.album-viewer [aria-label="Unfavorite photo"]')));
  await click('Close photo', photoViewer);
  await until(() => !document.querySelector('.album-viewer'));
  await click('Favorites', '.album-filters button');
  await until((title) => [...document.querySelectorAll('.album-tile')].some((item) => item.getAttribute('aria-label') === title && item.querySelector('.album-tile-favorite')), photoTitle);
  await click(photoTitle, '.album-tile');
  await click('Unfavorite photo', photoViewer);
  await until(() => !document.querySelector('.album-viewer'));
  await click('All photos', '.album-filters button');
  await click('Interactive swipe stack', albumButtons);
  await click('Next memory card');
  await until(() => Boolean(document.querySelector('[aria-label="Reset deck to first memory"]')));
  await click('Masonry layout', albumButtons);
  await click('Sort photos', albumButtons);
  await click('Group by month', '[role="listbox"][aria-label="Sort photos"] button');
  await until(() => Boolean(document.querySelector('.album-month[aria-label="Curated photos"]')));

  await click('Camera or add HD photo', albumButtons);
  await until(() => Boolean(document.querySelector('input[type="file"][multiple]')));
  await offline();
  await until(() => !navigator.onLine);
  await run(async () => {
    const image = document.createElement('canvas');
    image.width = 128;
    image.height = 96;
    const ctx = image.getContext('2d');
    ctx.fillStyle = '#be8296';
    ctx.fillRect(0, 0, 128, 96);
    const blob = await new Promise((resolve) => image.toBlob(resolve));
    const input = document.querySelector('input[type="file"][multiple]');
    const files = new DataTransfer();
    files.items.add(new File([blob], 'album-check.png', { type: blob.type }));
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await until(() => [...document.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Use HD Photo'));
  await click('Use HD Photo');
  await until(() => Boolean(document.querySelector('.album-month[aria-label="Today"] .album-tile img.is-loaded')));
  await run(() => document.querySelector('.album-month[aria-label="Today"] .album-tile').click());
  await click('Edit photo', photoViewer);
  await click('Rotate +90°', photoViewer);
  await androidBack();
  await until(() => Boolean(document.querySelector('.album-viewer [aria-label="Edit photo"]')));
  await click('Edit photo', photoViewer);
  await click('Caption', photoViewer);
  const caption = `Album check ${String(stamp).slice(-6)}`;
  await enter('input[aria-label="Photo caption"]', caption);
  await click('Save', photoViewer);
  await until((caption) => document.querySelector('.album-viewer-title h2')?.textContent === caption, caption);
  await click('Delete photo', photoViewer);
  await until(() => Boolean(document.querySelector('[aria-label="Delete memory?"]')));
  await click('Keep', '[aria-label="Delete memory?"] button');
  await until(() => !document.querySelector('[aria-label="Delete memory?"]'));
  await click('Delete photo', photoViewer);
  await click('Delete', '[aria-label="Delete memory?"] button');
  await until((caption) => [...document.querySelectorAll('.album-tile')].every((tile) => tile.getAttribute('aria-label') !== caption), caption);
  await online();
  await until(() => Boolean(document.querySelector('nav[aria-label="Primary navigation"]')));
  await click('Study', 'nav[aria-label="Primary navigation"] button');
  await until(() => Boolean(document.querySelector('.study-experience')));
  await run(() => window.__testUsePortraitSeed(0.99));
  await click('Album', 'nav[aria-label="Primary navigation"] button');
  await until((first) => {
    const canvas = document.querySelector('.album-living-portrait canvas[data-rendered]');
    return canvas && canvas.getAttribute('aria-label') !== first;
  }, firstPortrait);
  await run(() => window.__testUsePortraitSeed(null));

  for (const width of [320, 360, 390, 430, 768, 1280]) {
    await metric(width, width >= 768 ? 960 : 844);
    const overflow = await run(() => [...document.querySelectorAll('.album-content, .album-living-portrait, .album-library, .album-grid')]
      .filter((element) => element.getClientRects().length && element.scrollWidth > element.clientWidth + 1).map((element) => element.className));
    assert.deepEqual(overflow, [], `Album at ${width}px`);
    if (width === 1280) {
      assert(await run(() => {
        const grid = document.querySelector('.album-grid');
        return Number(getComputedStyle(grid).columnCount) === (grid.querySelectorAll('.album-tile').length >= 8 ? 4 : 3);
      }), 'Desktop masonry should fit the size of the collection');
      await shot('23-album-desktop');
    }
  }
  await metric(390);
  await changeTheme('Charcoal', 'dark');
  await until(() => document.querySelector('.album-tile img.is-loaded')?.naturalWidth);
  await shot('22-album-dark');
  await click('Sort photos', albumButtons);
  await shot('38-sort-tray-dark');
  await click('Close', '.tray-panel[aria-label="Sort photos"] button');
  await until(() => !document.querySelector('.tray-panel[aria-label="Sort photos"]'));
  await changeTheme('Ivory', 'light');
  console.log('Album inline mixed-glyph portrait, random photo selection, normal photo viewer, masonry, and offline editing passed');

  const photoId = await until(() => document.querySelector('.album-tile')?.dataset.notificationId);
  await tapNotification({ target: 'checkin', slot: 'evening' });
  await until(() => Boolean(document.querySelector('.daily-panel[data-notification-anchor="evening"][data-notification-highlight]')));
  const pastDay = '2026-11-01';
  await tapNotification({ target: 'checkin', slot: 'morning', dateKey: pastDay });
  await until(() => Boolean(document.querySelector('.daily-calendar[data-notification-highlight] [aria-pressed="true"]')));
  await tapNotification({ target: 'study' });
  await until(() => Boolean(document.querySelector('[data-notification-anchor="study"][data-notification-highlight]:not([hidden])')));
  await tapNotification({ target: 'study-reminder' });
  await until(() => Boolean(document.querySelector('details[open][data-notification-anchor="study-reminder"][data-notification-highlight]')));
  await tapNotification({ target: 'study-tests' });
  await until(() => Boolean(document.querySelector('#study-shared-tests[data-notification-highlight]')));
  await tapNotification({ target: 'album', itemId: photoId });
  await until((id) => [...document.querySelectorAll('.album-tile[data-notification-highlight]')].some((photo) => photo.dataset.notificationId === id), photoId);
  await tapNotification({ target: 'signal' });
  await until(() => Boolean(document.querySelector('.direct-signal-sheet [data-notification-highlight]')));
  await androidBack();
  await home();
  await tapNotification({ target: 'reflection' });
  await until(() => Boolean(document.querySelector('[data-tile="question"][data-notification-highlight]')));
  await tapNotification({ target: 'settings' });
  await until(() => Boolean(document.querySelector('.settings-body [data-notification-anchor="settings"][data-notification-highlight]')));
  await androidBack();
  await until(() => !document.querySelector('[aria-label="Settings"]'));

  const prefix = `notification-fixture-${stamp}`;
  const targetId = await run(async (prefix) => {
    const { LocalDatabase } = await import('/src/services/offline/index.js');
    const now = Date.now();
    const rows = Array.from({ length: 92 }, (_, index) => ({
      conversationId: 'main',
      messageId: `${prefix}-${index}`,
      senderId: 'anuj',
      text: `Notification test message ${index}`,
      clientCreatedAt: now - 10000 + index,
      deliveryStatus: 'READ'
    }));
    await LocalDatabase.bulkPut('messages', rows);
    return rows[0].messageId;
  }, prefix);
  await click('Daily', 'nav[aria-label="Primary navigation"] button');
  await offline();
  await until(() => !navigator.onLine);
  await tapNotification({ target: 'chat', itemId: targetId });
  await until((id) => [...document.querySelectorAll('.whisper-tray [data-notification-highlight]')].some((bubble) => bubble.dataset.notificationId === id), targetId);
  await until((id) => {
    const bubble = document.querySelector(`[data-msg-id="${id}"]`);
    const conversation = document.querySelector('.whisper-messages').getBoundingClientRect();
    const { top, bottom } = bubble.getBoundingClientRect();
    return top >= conversation.top - 1 && bottom <= conversation.bottom + 1;
  }, targetId);
  await until((id) => !document.querySelector(`[data-msg-id="${id}"]`).hasAttribute('data-notification-highlight'), targetId);
  await androidBack();
  await home();
  await online();

  await openDeviceSettings();
  await click('Lock now', '.settings-body button');
  await pinStage('unlock');
  const coldUrl = new URL(origin);
  coldUrl.searchParams.set('agnnuNotice', JSON.stringify({ target: 'chat', itemId: targetId }));
  await cdp('Page.navigate', { url: coldUrl.href });
  await until(() => document.querySelector('.app-lock-experience[data-stage="unlock"]') &&
    !new URL(location.href).searchParams.has('agnnuNotice'));
  assert.equal(await run(() => Boolean(document.querySelector('.whisper-tray'))), false);
  await tapPin(fixturePin);
  await until((id) => Boolean(document.querySelector(`[data-msg-id="${id}"][data-notification-highlight]`)), targetId);
  await androidBack();
  await home();
  await run(async (prefix) => {
    const { LocalDatabase } = await import('/src/services/offline/index.js');
    await Promise.all(Array.from({ length: 92 }, (_, index) => LocalDatabase.delete('messages', `${prefix}-${index}`)));
  }, prefix);
  console.log('Notification routing, exact older message scrolling, timed highlight, and a cold notification behind the PIN passed');

  assert.deepEqual(events.filter(e => e.method === 'Runtime.exceptionThrown').map(e => e.params.exceptionDetails.exception?.description), []);
} finally {
  await online().catch(() => {});
  close();
  await fetch(`${debuggerUrl}/json/close/${page.id}`).catch(() => {});
}
