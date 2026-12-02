const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_GROQ_MODEL = (import.meta.env?.VITE_GROQ_MODEL || 'qwen/qwen3.8-27b').trim();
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
  const apiKey = (import.meta.env?.VITE_GROQ_API_KEY || '').trim();
  const proxyUrl = (import.meta.env?.VITE_GROQ_PROXY_URL || '').trim();
  return { apiKey, proxyUrl };
}

export function isGroqConfigured() {
  const { apiKey, proxyUrl } = getGroqConfig();
  return Boolean(apiKey || proxyUrl);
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
  timeoutMs = 5500
}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const { apiKey, proxyUrl } = getGroqConfig();
  if (!apiKey && !proxyUrl) return null;

  const targetUrl = proxyUrl || GROQ_ENDPOINT;
  const headers = { 'Content-Type': 'application/json' };
  if (!proxyUrl && apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  for (const model of FALLBACK_MODELS) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch(targetUrl, {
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
      });

      if (!res.ok) continue;
      const data = await res.json();
      const raw = data?.choices?.[0]?.message?.content || '';
      const cleaned = cleanModelLine(raw);
      if (cleaned) return cleaned;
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
