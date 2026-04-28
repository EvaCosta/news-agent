import { searchNews } from "../lib/searchNews.js";

const ALLOWED_TIERS = ["fast", "best"];

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: { message: "Method not allowed" } });
  }

  const { keywords, tier = "best", maxResults = 3, token } = req.body || {};

  const appPassword = process.env.APP_PASSWORD;
  if (appPassword && token !== appPassword) {
    return res.status(401).json({ error: { message: "Não autorizado" } });
  }

  if (!keywords || typeof keywords !== "string") {
    return res.status(400).json({ error: { message: "Missing required field: keywords" } });
  }

  if (!ALLOWED_TIERS.includes(tier)) {
    return res.status(400).json({ error: { message: `Invalid tier: ${tier}` } });
  }

  try {
    const result = await searchNews({
      keywords,
      tier,
      maxResults: Math.min(Number(maxResults) || 3, 10),
    });
    return res.status(200).json(result);
  } catch (err) {
    return res.status(502).json({ error: { message: err.message } });
  }
}

export const config = {
  maxDuration: 30,
};
