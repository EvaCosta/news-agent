const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

const TIER_TO_MODEL = {
  fast: "gemini-2.5-flash-lite",
  best: "gemini-2.5-flash",
};

export const TIERS = [
  { value: "fast", label: "Rápido", sub: "Leve" },
  { value: "best", label: "Melhor", sub: "Padrão" },
];

function resolveModel(tier) {
  return TIER_TO_MODEL[tier] || TIER_TO_MODEL.best;
}

export async function searchNews({ keywords, tier, maxResults = 3 }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY not configured");

  const primaryModel = resolveModel(tier);
  const fallbackModel = TIER_TO_MODEL.fast;
  const data = await callWithFallback({ apiKey, primaryModel, fallbackModel, keywords, maxResults });
  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts || [])
    .map((p) => p.text)
    .filter(Boolean)
    .join("\n");

  const citations = (candidate?.groundingMetadata?.groundingChunks || [])
    .map((c) => c.web)
    .filter(Boolean)
    .map((w) => ({ title: w.title || "", url: w.uri || "" }))
    .filter((c) => c.url);

  let news = parseNewsJson(text);
  news = enrichWithCitations(news, citations);

  if (news.length === 0 && citations.length > 0) {
    news = citations.slice(0, maxResults).map((c) => ({
      titulo: c.title,
      manchete: "",
      resumo: "",
      destaque: "",
      hashtags: [],
      imagem_query: keywords,
      fonte: c.title,
      url: c.url,
    }));
  }

  return { news, citations };
}

async function callWithFallback({ apiKey, primaryModel, fallbackModel, keywords, maxResults }) {
  try {
    return await callGemini({ apiKey, model: primaryModel, keywords, maxResults });
  } catch (err) {
    if (primaryModel !== fallbackModel && err.status === 503) {
      return await callGemini({ apiKey, model: fallbackModel, keywords, maxResults });
    }
    throw err;
  }
}

async function callGemini({ apiKey, model, keywords, maxResults }) {
  const prompt = `Busque as últimas notícias sobre "${keywords}". Retorne APENAS um JSON válido (sem markdown, sem backticks) com esta estrutura exata:
{"noticias":[{
  "titulo":"título da notícia",
  "manchete":"gancho chamativo e impactante em 1 frase curta",
  "resumo":"resumo completo em 3-4 frases com contexto e detalhes relevantes",
  "destaque":"o ponto mais importante desta notícia em 1 frase curta",
  "hashtags":["#tag1","#tag2","#tag3"],
  "imagem_query":"2-3 english keywords for image search",
  "fonte":"nome do veículo de comunicação",
  "url":"https://url-real-da-noticia.com"
}]}
Retorne no máximo ${maxResults} notícias mais relevantes e recentes. IMPORTANTE: inclua a URL real de cada notícia. Responda SOMENTE o JSON, sem texto adicional.`;

  const res = await fetch(`${ENDPOINT}/${model}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      tools: [{ google_search: {} }],
      generationConfig: { maxOutputTokens: 8192, temperature: 0.4 },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    const err = new Error(`Gemini API ${res.status}: ${errText.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }

  return res.json();
}

function parseNewsJson(text) {
  try {
    const clean = text.replace(/```json|```/g, "").trim();
    const match = clean.match(/\{[\s\S]*"noticias"[\s\S]*\}/);
    if (match) return JSON.parse(match[0]).noticias || [];
  } catch {
    // ignore parse errors and fall through
  }
  return [];
}

function enrichWithCitations(news, citations) {
  const enriched = news.map((n) => {
    if (n.url && n.url !== "https://...") return n;
    const match = citations.find(
      (c) =>
        c.title &&
        n.titulo &&
        (c.title.toLowerCase().includes(n.titulo.toLowerCase().slice(0, 20)) ||
          n.titulo.toLowerCase().includes(c.title.toLowerCase().slice(0, 20)))
    );
    if (match) {
      return { ...n, url: match.url, fonte: n.fonte || match.title };
    }
    return n;
  });

  enriched.forEach((n, i) => {
    if (!n.url && citations[i]) {
      n.url = citations[i].url;
      if (!n.fonte) n.fonte = citations[i].title;
    }
  });

  return enriched;
}
