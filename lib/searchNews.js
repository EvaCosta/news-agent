import * as gemini from "./providers/gemini.js";

const PROVIDERS = {
  gemini,
};

const DEFAULT_PROVIDER = "gemini";

function getProvider() {
  const name = process.env.NEWS_PROVIDER || DEFAULT_PROVIDER;
  const provider = PROVIDERS[name];
  if (!provider) throw new Error(`Unknown provider: ${name}`);
  return provider;
}

export async function searchNews(opts) {
  return getProvider().searchNews(opts);
}
