import { fetchAppApi, resolveAppApiUrl } from './appApi.js';
import { getFirebaseIdToken } from './auth.js';

const DEFAULT_GROQ_MODEL = (import.meta.env?.VITE_GROQ_MODEL || 'llama-3.3-70b-versatile').trim();
const FALLBACK_MODELS = [DEFAULT_GROQ_MODEL, 'openai/gpt-oss-20b'].filter(
  (v, i, arr) => Boolean(v) && arr.indexOf(v) === i
);

const recentHeroLines = [];
const recentQuestions = [];
const recentQuickNotes = [];

const HERO_LINE_CACHE_KEY = 'agnnu_hero_love_line_v1';
const DAILY_QUESTION_CACHE_KEY = 'agnnu_daily_question_cache_v1';
const heroInFlight = new Map();
const questionInFlight = new Map();

export function getCachedHeroLine(cacheKey) {
  if (!cacheKey || typeof localStorage === 'undefined') return '';
  try {
    const raw = JSON.parse(localStorage.getItem(HERO_LINE_CACHE_KEY) || 'null');
    return raw?.key === cacheKey && typeof raw?.text === 'string' ? raw.text : '';
  } catch {
    return '';
  }
}

export function setCachedHeroLine(cacheKey, text) {
  if (!cacheKey || !text || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(HERO_LINE_CACHE_KEY, JSON.stringify({ key: cacheKey, text }));
  } catch {
    // Ignore storage quota
  }
}

export function getCachedDailyQuestion(dayKey) {
  if (!dayKey || typeof localStorage === 'undefined') return '';
  try {
    const raw = JSON.parse(localStorage.getItem(DAILY_QUESTION_CACHE_KEY) || 'null');
    return raw?.dayKey === dayKey && typeof raw?.question === 'string' ? raw.question : '';
  } catch {
    return '';
  }
}

export function setCachedDailyQuestion(dayKey, question) {
  if (!dayKey || !question || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(DAILY_QUESTION_CACHE_KEY, JSON.stringify({ dayKey, question }));
  } catch {
    // Ignore storage quota
  }
}

function getGroqConfig() {
  return { proxyUrl: resolveAppApiUrl(import.meta.env?.VITE_GROQ_PROXY_URL, '/api/groq') };
}

export function isGroqConfigured() {
  const { proxyUrl } = getGroqConfig();
  return Boolean(proxyUrl);
}

function rememberUnique(list, text, max = 12) {
  if (!text) return;
  list.unshift(text);
  if (list.length > max) list.length = max;
}

function cleanModelLine(raw = '') {
  return String(raw)
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim()
    .replace(/^["“'*\-\d.\s]+/, '')
    .replace(/["”']+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function callGroqChat({
  systemPrompt,
  userPrompt,
  temperature = 0.95,
  maxTokens = 140,
  timeoutMs = 5500,
  models = FALLBACK_MODELS,
  rawMode = false
}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const { proxyUrl } = getGroqConfig();
  if (!proxyUrl) return null;

  const token = await getFirebaseIdToken().catch(() => null);
  if (!token) return null;

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`
  };

  const candidateModels = (Array.isArray(models) && models.length > 0 ? models : FALLBACK_MODELS).filter(
    (v, i, arr) => Boolean(v) && arr.indexOf(v) === i
  );

  for (const model of candidateModels) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetchAppApi(proxyUrl, {
        method: 'POST',
        headers,
        signal: controller?.signal,
        body: JSON.stringify({
          model,
          temperature,
          top_p: 0.94,
          max_tokens: maxTokens,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        })
      }, timeoutMs);

      if (!res.ok) continue;
      const data = await res.json();
      const raw = data?.choices?.[0]?.message?.content || '';
      if (rawMode) {
        const stripped = String(raw)
          .replace(/<think>[\s\S]*?<\/think>/gi, '')
          .replace(/```json\s*/gi, '')
          .replace(/```\s*/g, '')
          .trim();
        if (stripped) return stripped;
      } else {
        const cleaned = cleanModelLine(raw);
        if (cleaned) return cleaned;
      }
    } catch {
      // Try next fallback model
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  return null;
}

const FALLBACK_HERO_LINES = [
  'Even on ordinary afternoons, my mind still wanders softly back to you.',
  'Distance is quiet whenever I remember how effortlessly you feel like home.',
  'Out of every hour in the day, the ones shared with you stay warmest.',
  'You make every small ordinary moment feel worth remembering forever.',
  'No matter how busy today gets, you are still my favorite thought.'
];

const FALLBACK_QUESTIONS = [
  'What tiny habit of mine secretly makes you smile the most?',
  'If we could teleport to one peaceful place tonight, where would we go?',
  'What memory of us still feels like it happened yesterday?',
  'What is something small I can do this week to make your day lighter?',
  'Which song describes how you feel about us right now?'
];

/**
 * Generates one short, intimate romantic line for the Home Hero Greeting Card.
 */
export async function generateHeroLoveLine({
  myName = 'Anuj',
  partnerName = 'Anvesha',
  period = 'evening',
  dayLabel = '',
  mood = '',
  exclude = ''
} = {}) {
  const entropy = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const avoidList = [exclude, ...recentHeroLines.slice(0, 4)].filter(Boolean).join(' | ');

  const text = await callGroqChat({
    temperature: 0.98,
    maxTokens: 56,
    systemPrompt:
      'You write one brief, poetic, sincere romantic sentence (10 to 18 words max) for a private couple app. Warm editorial tone, no hashtags, no quotation marks, no cringe clichés.',
    userPrompt: `Time: ${period}. Milestone: ${dayLabel || 'together'}. From ${myName} thinking of ${partnerName}. Mood: ${mood || 'warm'}. Avoid repeating: ${avoidList || 'none'}. Seed: ${entropy}. Return ONLY the single sentence.`
  });

  if (text) {
    rememberUnique(recentHeroLines, text);
    return text;
  }

  const candidate =
    FALLBACK_HERO_LINES.find((l) => l !== exclude && !recentHeroLines.includes(l)) ||
    FALLBACK_HERO_LINES[Math.floor(Math.random() * FALLBACK_HERO_LINES.length)];
  rememberUnique(recentHeroLines, candidate);
  return candidate;
}

/**
 * Token-safe daily wrapper: returns cached line for cacheKey (e.g. `${me}:${dayKey}`)
 * and deduplicates concurrent StrictMode/mount calls. Only calls Groq when forced or missing.
 */
export async function getOrCreateDailyHeroLine(cacheKey, params = {}, { force = false } = {}) {
  if (!force) {
    const cached = getCachedHeroLine(cacheKey);
    if (cached) return cached;
  }
  if (!force && heroInFlight.has(cacheKey)) {
    return heroInFlight.get(cacheKey);
  }
  const promise = generateHeroLoveLine(params)
    .then((line) => {
      if (line) setCachedHeroLine(cacheKey, line);
      return line;
    })
    .finally(() => {
      heroInFlight.delete(cacheKey);
    });
  heroInFlight.set(cacheKey, promise);
  return promise;
}

/**
 * Generates a fresh random Daily Reflection question for both partners to answer.
 */
export async function generateDailyReflectionQuestion({
  myName = 'Anuj',
  partnerName = 'Anvesha',
  period = 'evening',
  exclude = ''
} = {}) {
  const entropy = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const avoidList = [exclude, ...recentQuestions.slice(0, 5)].filter(Boolean).join(' | ');

  const text = await callGroqChat({
    temperature: 1.0,
    maxTokens: 52,
    systemPrompt:
      'You create thoughtful, heartfelt, or gently playful daily reflection questions for a committed couple (9 to 16 words, ending with a question mark). Never repeat standard generic icebreakers.',
    userPrompt: `Create one fresh question for ${myName} & ${partnerName} during ${period}. Avoid anything similar to: ${avoidList || 'none'}. Seed: ${entropy}. Return ONLY the question.`
  });

  if (text) {
    const formatted = text.endsWith('?') ? text : `${text.replace(/[.!]+$/, '')}?`;
    rememberUnique(recentQuestions, formatted);
    return formatted;
  }

  const fallback =
    FALLBACK_QUESTIONS.find((q) => q !== exclude && !recentQuestions.includes(q)) ||
    FALLBACK_QUESTIONS[Math.floor(Math.random() * FALLBACK_QUESTIONS.length)];
  rememberUnique(recentQuestions, fallback);
  return fallback;
}

/**
 * Token-safe daily reflection wrapper: returns local cached question if already generated
 * for today (`dayKey`) and deduplicates concurrent calls.
 */
export async function getOrCreateDailyQuestion(dayKey, params = {}, { force = false } = {}) {
  if (!force) {
    const cached = getCachedDailyQuestion(dayKey);
    if (cached) return cached;
  }
  if (!force && questionInFlight.has(dayKey)) {
    return questionInFlight.get(dayKey);
  }
  const promise = generateDailyReflectionQuestion(params)
    .then((q) => {
      if (q) setCachedDailyQuestion(dayKey, q);
      return q;
    })
    .finally(() => {
      questionInFlight.delete(dayKey);
    });
  questionInFlight.set(dayKey, promise);
  return promise;
}

/**
 * Crafts a unique one-click greeting or quick note every time it is tapped
 * (morning, afternoon, good evening, good night, miss you, ate yet, etc.).
 */
export async function generateFreshQuickNote({
  myName = 'Anuj',
  partnerName = 'Anvesha',
  period = 'evening',
  intent = 'Good evening note',
  myMood = '',
  fallbackText = ''
} = {}) {
  const entropy = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const avoidList = [fallbackText, ...recentQuickNotes.slice(0, 5)].filter(Boolean).join(' | ');

  const text = await callGroqChat({
    temperature: 1.0,
    maxTokens: 48,
    timeoutMs: 3200,
    systemPrompt:
      'Write a short, warm, affectionate text ping (6 to 15 words, optionally 1 subtle emoji) from one partner to the other. Natural, loving, never robotic, fresh wording every single time.',
    userPrompt: `Sender: ${myName}. Receiver: ${partnerName}. Time: ${period}. Intent: "${intent}". Sender mood: ${myMood || 'affectionate'}. Do NOT repeat: ${avoidList || 'none'}. Seed: ${entropy}. Return ONLY the single short message.`
  });

  if (text) {
    rememberUnique(recentQuickNotes, text);
    return text;
  }

  return fallbackText || intent;
}

/**
 * Generates a fresh playful/caring message for a one-click partner alarm buzz.
 */
export async function generateFreshAlarmMessage({
  myName = 'Anuj',
  partnerName = 'Anvesha',
  baseIntent = 'Check your phone'
} = {}) {
  const entropy = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const text = await callGroqChat({
    temperature: 0.95,
    maxTokens: 36,
    timeoutMs: 2800,
    systemPrompt:
      'Write a playful or sweet 4 to 9 word partner phone-buzz alert. Expressive, loving, optional 1 emoji.',
    userPrompt: `From ${myName} buzzing ${partnerName}. Alert intent: "${baseIntent}". Seed: ${entropy}. Return ONLY the alert text.`
  });
  return text || baseIntent;
}

/**
 * Drafts a fresh private Secret Whisper line.
 */
export async function generateFreshWhisperSuggestion({
  myName = 'Anuj',
  partnerName = 'Anvesha',
  period = 'night'
} = {}) {
  const entropy = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const text = await callGroqChat({
    temperature: 0.98,
    maxTokens: 56,
    systemPrompt:
      'Write one intimate, tender, private secret whisper (10 to 20 words) between two partners in love. Soft editorial romance, no hashtags or quotes.',
    userPrompt: `From ${myName} to ${partnerName} during ${period}. Seed: ${entropy}. Return ONLY the whisper line.`
  });
  return text || 'No matter how quiet the night gets, my favorite place is right beside you.';
}

/**
 * Drafts a warm heartfelt Love Note suggestion ready to personalize and save.
 */
export async function generateFreshLoveNoteSuggestion({
  myName = 'Anuj',
  partnerName = 'Anvesha',
  period = 'evening'
} = {}) {
  const entropy = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const text = await callGroqChat({
    temperature: 0.95,
    maxTokens: 76,
    systemPrompt:
      'Write one short heartfelt love note (16 to 28 words) in warm romantic prose from one partner to the other. No hashtags or quotes.',
    userPrompt: `From ${myName} to ${partnerName} during ${period}. Seed: ${entropy}. Return ONLY the note body.`
  });
  return (
    text ||
    `Thank you for making every ordinary day feel softer and brighter just by being in my life, ${partnerName}.`
  );
}

const recentAiFlirtPushes = [];

const DEVICE_FLIRT_FALLBACKS = {
  low_battery: [
    ({ partnerName, pct }) => ({
      title: `Battery alert from your lover 🔋`,
      body: `${partnerName} phone ${pct}% pe hai, charger laga lo jaan… tumhari battery low hui toh mera dil hang ho jayega 😭💘`
    }),
    ({ pct }) => ({
      title: `Low battery = low pyaar? No way ⚡`,
      body: `Baby ${pct}% battery bachi hai! Charge pe lagao phone, abhi toh full night cringe flirt karna baaki hai 😘🔌`
    }),
    ({ pct }) => ({
      title: `Emergency pyaar notification 🚨`,
      body: `Your phone is at ${pct}% and you are still stealing 100% of my heart, go plug in the charger cutiee 🔋❤️`
    })
  ],
  charging: [
    () => ({
      title: `Charging mode ON ⚡`,
      body: `Phone ko toh charger mil gaya Madam ji, mujhe aapka cute sa ek reply kab milega? 🥺👉👈`
    }),
    () => ({
      title: `Full voltage romance 🔥`,
      body: `Phone charge ho raha hai aur main yahan tumhare baare mein soch ke overheat ho raha hoon 😳⚡❤️`
    })
  ],
  silent_or_dnd: [
    () => ({
      title: `Silent phone, loud dil 🔕💓`,
      body: `Phone silent pe rakh ke kya chhupa rahi ho jaan? Mera pyaar toh DND bhi bypass kar deta hai 😏💘`
    }),
    () => ({
      title: `DND cannot block me 😌`,
      body: `You put your phone on silent, too bad my heart still rings for you at 100% volume baby 🥰🔔`
    })
  ],
  vibrate: [
    () => ({
      title: `Bzz bzz… pyaar incoming 📳`,
      body: `Phone vibrate pe hai na? Soch lo har vibration mera ek virtual flying kiss hai tumhare liye 😘💋`
    })
  ],
  late_night: [
    () => ({
      title: `Raat ki cringe yaad 🌙`,
      body: `So gayi kya jaan, ya abhi bhi pillow pakad ke mere baare mein hi overthink kar rahi ho? 😉❤️`
    }),
    () => ({
      title: `Late night confession ✨`,
      body: `Itni raat ko neend chura ke baithi ho… kam se kam sapno mein toh haath pakad lena baby 🌙🥺💘`
    })
  ],
  morning: [
    () => ({
      title: `Utho jaanu ☀️`,
      body: `Good morning sunshine! Jaldi utho, aaj firse tumpe beinteha cringe lines maarne ka target hai 😘🌸`
    }),
    () => ({
      title: `Morning pyaar check ☀️`,
      body: `Wake up cutie, today’s weather forecast is 100% chance of me annoying you with love 💘✨`
    })
  ],
  distance_far: [
    ({ km }) => ({
      title: `${km} km door, phir bhi dil paas 🥺`,
      body: `Ye ${km} km ki doori bhi kya cheez hai baby, aankh band karo main wahin bagal mein hoon 😘💞`
    }),
    ({ km }) => ({
      title: `Long-distance cringe alert ✈️❤️`,
      body: `${km} km away and you're still the only notification I ever want to see on my lock screen 🥰`
    })
  ],
  flirty_general: [
    ({ partnerName }) => ({
      title: `Kuch zaroori baat suno ${partnerName} 😳`,
      body: `Tum google ho kya? Kyunki mere har sawaal ka cute sa jawaab bas tum hi ho yaar 😍💘`
    }),
    () => ({
      title: `Cringe level: 1000/10 😌💋`,
      body: `Kya kar rahi ho baby? Phone chhodo aur thoda sa mujhe bhi yaad kar lo, free mein pyaar mil raha hai 🥺❤️`
    }),
    () => ({
      title: `Warning: Too much pyaar ⚠️💘`,
      body: `Doctor ne bola hai roz ek baar tumhari awaaz na sunu toh cuteness deficiency ho jaati hai 😘🩺`
    }),
    () => ({
      title: `Excuse me Madam/Sir ji 😏`,
      body: `If being dangerously cute were a crime, you would be serving a life sentence in my heart forever ❤️🔒`
    })
  ]
};

export function pickDeviceTriggerContext({
  partnerDevice = null,
  myDevice = null,
  period = 'evening',
  distanceKm = null
} = {}) {
  const pct = typeof partnerDevice?.batteryPct === 'number' ? partnerDevice.batteryPct : null;
  if (pct !== null && pct > 0 && pct <= 25 && !partnerDevice?.charging) {
    return { reason: 'low_battery', detail: `partner battery ${pct}%`, pct };
  }
  if (partnerDevice?.dndActive || partnerDevice?.ringerMode === 'silent') {
    return { reason: 'silent_or_dnd', detail: partnerDevice?.dndActive ? 'DND active' : 'phone on silent', pct };
  }
  if (partnerDevice?.charging) {
    return { reason: 'charging', detail: `charging (${pct ?? '?'}%)`, pct };
  }
  if (partnerDevice?.ringerMode === 'vibrate') {
    return { reason: 'vibrate', detail: 'phone on vibrate', pct };
  }
  if (period === 'night' || period === 'late_night') {
    return { reason: 'late_night', detail: 'late night IST', pct };
  }
  if (period === 'morning') {
    return { reason: 'morning', detail: 'morning IST', pct };
  }
  if (typeof distanceKm === 'number' && distanceKm >= 5) {
    return { reason: 'distance_far', detail: `${Math.round(distanceKm)} km apart`, pct, km: Math.round(distanceKm) };
  }
  const myPlat = myDevice?.platform || 'Phone';
  const partnerPlat = partnerDevice?.platform || 'Phone';
  return { reason: 'flirty_general', detail: `${myPlat} -> ${partnerPlat}`, pct };
}

/**
 * Uses Groq AI to craft extra-cheesy, cringey-flirty Hinglish or English push notifications
 * tailored to both partners' real device states (battery, silent/DND, charging, platform, distance, IST time).
 */
export async function generateAiCringeFlirtNotification({
  senderRole = 'anuj',
  senderName = 'Anuj',
  partnerName = 'Anvesha',
  senderDevice = null,
  partnerDevice = null,
  period = 'evening',
  distanceKm = null,
  partnerMood = '',
  preferEnglish = null
} = {}) {
  const trigger = pickDeviceTriggerContext({ partnerDevice, myDevice: senderDevice, period, distanceKm });
  const useEnglish = preferEnglish !== null ? Boolean(preferEnglish) : Math.random() < 0.25;
  const languageStyle = useEnglish
    ? 'playful cute English with max 1-2 emojis'
    : 'filmy, extra-cringe romantic Hinglish (Roman Hindi + English words like jaan, baby, cutie, dil, pagal) with 1-2 emojis';

  const senderSummary = [
    senderDevice?.platform || 'Android',
    typeof senderDevice?.batteryPct === 'number' ? `${senderDevice.batteryPct}% battery` : null,
    senderDevice?.charging ? 'charging' : null
  ]
    .filter(Boolean)
    .join(', ');

  const partnerSummary = [
    partnerDevice?.platform || 'Android',
    typeof partnerDevice?.batteryPct === 'number' ? `${partnerDevice.batteryPct}% battery` : null,
    partnerDevice?.charging ? 'charging' : null,
    partnerDevice?.dndActive ? 'DND on' : partnerDevice?.ringerMode ? `${partnerDevice.ringerMode} mode` : null
  ]
    .filter(Boolean)
    .join(', ');

  const entropy = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const avoidList = recentAiFlirtPushes.slice(0, 5).join(' | ');

  const raw = await callGroqChat({
    temperature: 1.05,
    maxTokens: 90,
    timeoutMs: 4200,
    systemPrompt:
      'You generate hilarious, super-cheesy, cringey-flirty couple push notifications from one partner to the other. Format strictly as: TITLE | BODY (two short parts separated by " | "). Keep TITLE under 6 words and BODY under 24 words. Never be mean or creepy; always affectionate, dramatic, filmy, playful romance. No hashtags or surrounding quotes.',
    userPrompt: `Language style: ${languageStyle}. From: ${senderName} (${senderRole}, ${senderSummary}) to ${partnerName} (${partnerSummary}). Context hook: ${trigger.detail}. Partner mood: ${partnerMood || 'sweet'}. Time: ${period}. Distance: ${typeof distanceKm === 'number' ? `${Math.round(distanceKm)} km` : 'close'}. Avoid: ${avoidList || 'none'}. Seed: ${entropy}. Return ONLY "TITLE | BODY".`
  });

  if (raw && raw.includes('|')) {
    const parts = raw.split('|');
    const title = cleanModelLine(parts[0]).slice(0, 60);
    const body = cleanModelLine(parts.slice(1).join(' ')).slice(0, 180);
    if (title && body) {
      rememberUnique(recentAiFlirtPushes, body);
      return { title, body, triggerReason: trigger.reason, language: useEnglish ? 'en' : 'hinglish', source: 'groq' };
    }
  }
  if (raw && raw.length > 8) {
    rememberUnique(recentAiFlirtPushes, raw);
    return {
      title: `${senderName} sent a flirty thought 💘`,
      body: raw.slice(0, 180),
      triggerReason: trigger.reason,
      language: useEnglish ? 'en' : 'hinglish',
      source: 'groq'
    };
  }

  const bank = DEVICE_FLIRT_FALLBACKS[trigger.reason] || DEVICE_FLIRT_FALLBACKS.flirty_general;
  const pickedFn = bank[Math.floor(Math.random() * bank.length)];
  const fallback = pickedFn({
    senderName,
    partnerName,
    pct: trigger.pct ?? 20,
    km: trigger.km ?? 10
  });
  rememberUnique(recentAiFlirtPushes, fallback.body);
  return { ...fallback, triggerReason: trigger.reason, language: 'hinglish', source: 'fallback' };
}

const FALLBACK_STUDY_QUIZZES = {
  DSA: [
    {
      question: 'What is the average time complexity of binary search on a sorted array?',
      options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
      correctIndex: 1,
      explanation: 'Binary search halves the remaining search space on every step.'
    },
    {
      question: 'Which data structure follows LIFO (Last In, First Out) ordering?',
      options: ['Queue', 'Min-Heap', 'Stack', 'Hash Map'],
      correctIndex: 2,
      explanation: 'A stack pushes and pops elements from the same top end.'
    },
    {
      question: 'Which traversal of a Binary Search Tree yields keys in sorted ascending order?',
      options: ['Pre-order', 'In-order', 'Post-order', 'Level-order'],
      correctIndex: 1,
      explanation: 'In-order visits Left -> Root -> Right, producing sorted values in a BST.'
    },
    {
      question: 'Which algorithm finds shortest paths in a weighted graph with non-negative edges?',
      options: ['Kruskal', 'DFS', 'Dijkstra', 'Prim'],
      correctIndex: 2,
      explanation: 'Dijkstra greedily relaxes shortest distances from the source vertex.'
    },
    {
      question: 'What is the worst-case time complexity of looking up a key in a balanced AVL tree?',
      options: ['O(1)', 'O(log n)', 'O(n)', 'O(n^2)'],
      correctIndex: 1,
      explanation: 'AVL trees maintain O(log n) height after every insertion or deletion.'
    }
  ],
  JavaScript: [
    {
      question: 'Which array method returns a new array without mutating the original array?',
      options: ['splice()', 'sort()', 'map()', 'reverse()'],
      correctIndex: 2,
      explanation: 'map() creates and returns a new array of transformed elements.'
    },
    {
      question: 'Which queue has higher priority in the JavaScript Event Loop?',
      options: ['Macrotask queue (setTimeout)', 'Microtask queue (Promise.then)', 'Animation frames', 'I/O callbacks'],
      correctIndex: 1,
      explanation: 'All pending microtasks drain before the next macrotask executes.'
    },
    {
      question: 'What does typeof null evaluate to in JavaScript?',
      options: ['"null"', '"undefined"', '"object"', '"boolean"'],
      correctIndex: 2,
      explanation: 'Historically, typeof null returns "object" due to JS language legacy.'
    },
    {
      question: 'Which keyword creates a block-scoped binding that cannot be reassigned?',
      options: ['var', 'let', 'const', 'static'],
      correctIndex: 2,
      explanation: 'const is block-scoped and disallows reassignment of the binding.'
    },
    {
      question: 'What does Promise.allSettled() do when one promise rejects?',
      options: ['Rejects immediately', 'Waits for all promises and returns their status objects', 'Retries the failed promise', 'Returns null'],
      correctIndex: 1,
      explanation: 'Promise.allSettled() always resolves once every promise fulfills or rejects.'
    }
  ],
  General: [
    {
      question: 'Which study technique alternates 25-minute focus sprints with 5-minute breaks?',
      options: ['Spaced Repetition', 'Pomodoro Technique', 'Feynman Technique', 'Leitner System'],
      correctIndex: 1,
      explanation: 'The Pomodoro Technique structures focused intervals with short recovery breaks.'
    },
    {
      question: 'Which active learning method tests understanding by teaching a concept in simple words?',
      options: ['Passive reading', 'Feynman Technique', 'Highlighting', 'Cramming'],
      correctIndex: 1,
      explanation: 'Explaining a topic simply quickly exposes gaps in understanding.'
    },
    {
      question: 'Why does spaced repetition improve long-term retention?',
      options: ['Reviews material right before forgetting', 'Uses smaller fonts', 'Reads everything once rapidly', 'Avoids practice testing'],
      correctIndex: 0,
      explanation: 'Increasing intervals strengthen memory retrieval pathways.'
    },
    {
      question: 'What is "active recall" when studying?',
      options: ['Re-reading highlighted pages', 'Testing yourself from memory without looking at notes', 'Listening at 2x speed only', 'Copying slides word-for-word'],
      correctIndex: 1,
      explanation: 'Retrieving answers from memory forces stronger neural encoding.'
    },
    {
      question: 'What is the ideal duration of a quick review break after a 25-50m focus block?',
      options: ['5-10 minutes away from screens', '45 minutes of social scrolling', '0 minutes', '3 hours'],
      correctIndex: 0,
      explanation: 'Brief screen-free breaks restore attention without losing momentum.'
    }
  ]
};

const DIFFICULTY_GUIDANCE = {
  easy: 'Easy / Beginner level: test core definitions, foundational formulas, terminology, and direct concepts.',
  medium: 'Medium / Intermediate level: test conceptual understanding, application, comparisons, and standard problem solving.',
  hard: 'Hard / Advanced level: test multi-step analytical reasoning, subtle traps/edge cases, numerical/code tracing, and exam-grade synthesis.'
};

/**
 * Generates multiple-choice Quick Quiz questions for a specific subject & difficulty via Groq API,
 * falling back cleanly to curated offline questions when offline or unconfigured.
 */
export async function generateStudyQuickQuiz({
  subject = '',
  topic = 'General',
  difficulty = 'medium',
  count = 5
} = {}) {
  const cleanSubject = String(subject || topic || 'General').trim() || 'General';
  const cleanTopic = String(topic || '').trim();
  const focusLabel =
    cleanTopic && cleanTopic.toLowerCase() !== cleanSubject.toLowerCase()
      ? `${cleanSubject} (${cleanTopic})`
      : cleanSubject;
  const cleanDifficulty = ['easy', 'medium', 'hard'].includes(String(difficulty).toLowerCase())
    ? String(difficulty).toLowerCase()
    : 'medium';
  const targetCount = Math.max(3, Math.min(10, Number(count) || 5));
  const entropy = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

  const raw = await callGroqChat({
    temperature: 0.55,
    maxTokens: 1650,
    timeoutMs: 12000,
    rawMode: true,
    models: ['llama-3.3-70b-versatile', DEFAULT_GROQ_MODEL, 'openai/gpt-oss-20b', 'llama-3.1-8b-instant'],
    systemPrompt:
      'You are an expert subject tutor and exam setter. Return ONLY a valid JSON array (no markdown fences, no commentary) of distinct multiple-choice questions. Every object must have keys: "question" (string), "options" (array of 4 concise answer strings), "correctIndex" (integer 0..3), "explanation" (1 crisp sentence explaining why).',
    userPrompt: `Subject: "${cleanSubject}"${cleanTopic && cleanTopic.toLowerCase() !== cleanSubject.toLowerCase() ? `, Focus Topic: "${cleanTopic}"` : ''}.
Difficulty: ${cleanDifficulty.toUpperCase()} — ${DIFFICULTY_GUIDANCE[cleanDifficulty]}
Generate ${targetCount} accurate, fresh MCQs strictly on ${focusLabel} at ${cleanDifficulty.toUpperCase()} difficulty. Seed: ${entropy}. Return ONLY the JSON array.`
  });

  if (raw) {
    try {
      const jsonMatch = raw.match(/\[[\s\S]*\]/);
      let parsed = JSON.parse(jsonMatch ? jsonMatch[0] : raw);
      if (parsed && !Array.isArray(parsed) && Array.isArray(parsed.questions)) {
        parsed = parsed.questions;
      }
      if (Array.isArray(parsed) && parsed.length >= 2) {
        const normalized = parsed
          .map((q, idx) => {
            const opts = Array.isArray(q?.options) ? q.options.slice(0, 4).map((o) => String(o).trim()) : [];
            const ci = Number(q?.correctIndex);
            if (!q?.question || opts.length < 2 || !Number.isInteger(ci) || ci < 0 || ci >= opts.length) {
              return null;
            }
            return {
              id: `q-${Date.now()}-${idx}`,
              question: String(q.question).trim(),
              options: opts,
              correctIndex: ci,
              difficulty: cleanDifficulty,
              explanation: String(q.explanation || '').trim()
            };
          })
          .filter(Boolean)
          .slice(0, targetCount);
        if (normalized.length >= 2) {
          return {
            subject: cleanSubject,
            topic: focusLabel,
            difficulty: cleanDifficulty,
            questions: normalized,
            source: 'groq'
          };
        }
      }
    } catch {
      // Fallback below
    }
  }

  const matchedKey = Object.keys(FALLBACK_STUDY_QUIZZES).find((k) =>
    focusLabel.toLowerCase().includes(k.toLowerCase())
  );
  const bank = FALLBACK_STUDY_QUIZZES[matchedKey] || FALLBACK_STUDY_QUIZZES.General;
  const fallbackQs = bank
    .map((q, idx) => ({ ...q, id: `q-fb-${idx}`, difficulty: cleanDifficulty }))
    .slice(0, targetCount);
  return {
    subject: cleanSubject,
    topic: focusLabel,
    difficulty: cleanDifficulty,
    questions: fallbackQs,
    source: 'offline-bank'
  };
}

export async function generateWeatherCareNote({ condition, temperature, tip }) {
  const note = await callGroqChat({
    temperature: 0.65,
    maxTokens: 48,
    timeoutMs: 2000,
    models: FALLBACK_MODELS.slice(0, 1),
    systemPrompt: 'Rewrite the supplied care tip as a warm, natural message from one partner to another. Use at most 20 words. Only use the supplied weather and tip. Do not add warnings, medical advice or forecasts. Return only the message.',
    userPrompt: `Weather: ${condition}, ${temperature} °C. Care tip: ${tip}`
  });
  return note || tip;
}
