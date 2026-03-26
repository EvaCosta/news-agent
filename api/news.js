const ALLOWED_MODELS = [
  "claude-haiku-4-5-20251001",
  "claude-sonnet-4-20250514",
];

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: { message: "Method not allowed" } });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: { message: "API key not configured on server" } });
  }

  const { model, messages, tools, max_tokens, token } = req.body || {};

  const appPassword = process.env.APP_PASSWORD;
  if (appPassword && token !== appPassword) {
    return res.status(401).json({ error: { message: "Não autorizado" } });
  }

  if (!model || !messages) {
    return res.status(400).json({ error: { message: "Missing required fields: model, messages" } });
  }

  if (!ALLOWED_MODELS.includes(model)) {
    return res.status(400).json({ error: { message: `Model not allowed: ${model}` } });
  }

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        messages,
        tools: tools || undefined,
        max_tokens: Math.min(max_tokens || 1024, 4096),
      }),
    });

    const data = await response.json();
    return res.status(response.status).json(data);
  } catch (err) {
    return res.status(502).json({ error: { message: `Proxy error: ${err.message}` } });
  }
}

export const config = {
  maxDuration: 30,
};
