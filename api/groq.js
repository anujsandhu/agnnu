import { requireAuthorizedCoupleMember } from './_lib/security.js';

const ALLOWED_MODELS = new Set([
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-20b'
]);

/**
 * Authenticated Vercel serverless proxy for Groq API.
 * Enforces Firebase ID Token + coupleMembers membership + rate limiting + model/token bounds.
 */
export function createGroqHandler({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  return async function handler(req, res) {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const member = await requireAuthorizedCoupleMember(req, res, {
      route: 'groq',
      maxRequests: 25,
      windowMs: 60_000,
      env,
      fetchImpl
    });
    if (!member) return undefined;

    const apiKey = String(env.GROQ_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(503).json({ error: 'Groq API key not configured on server' });
    }

    const body = req.body || {};
    const requestedModel = String(body.model || 'llama-3.3-70b-versatile').trim();
    const model = ALLOWED_MODELS.has(requestedModel) ? requestedModel : 'llama-3.3-70b-versatile';
    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    if (rawMessages.length === 0 || rawMessages.length > 8) {
      return res.status(400).json({ error: 'Valid messages array (1..8 items) required' });
    }

    const sanitizedMessages = rawMessages.map((m) => ({
      role: ['system', 'user', 'assistant'].includes(m?.role) ? m.role : 'user',
      content: String(m?.content || '').slice(0, 6000)
    }));

    const safePayload = {
      model,
      temperature: Math.max(0, Math.min(1.5, Number(body.temperature ?? 0.7))),
      top_p: Math.max(0.1, Math.min(1, Number(body.top_p ?? 0.94))),
      max_tokens: Math.max(16, Math.min(2000, Number(body.max_tokens ?? 512))),
      messages: sanitizedMessages
    };

    try {
      const upstream = await fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify(safePayload)
      });
      const text = await upstream.text();
      res.status(upstream.status);
      res.setHeader?.('Content-Type', 'application/json');
      return res.send(text);
    } catch {
      return res.status(502).json({ error: 'Upstream Groq request failed' });
    }
  };
}

export default createGroqHandler();
