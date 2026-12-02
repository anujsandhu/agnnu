/**
 * Optional Vercel serverless proxy for Groq API so web deployments can keep
 * GROQ_API_KEY server-side when VITE_GROQ_PROXY_URL=/api/groq is configured.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const apiKey = (process.env.GROQ_API_KEY || process.env.VITE_GROQ_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(503).json({ error: 'Groq API key not configured on server' });
  }

  try {
    const upstream = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(req.body || {})
    });
    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', 'application/json');
    return res.send(text);
  } catch {
    return res.status(502).json({ error: 'Upstream Groq request failed' });
  }
}
