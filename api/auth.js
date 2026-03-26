export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { password } = req.body || {};
  const secret = process.env.APP_PASSWORD;

  if (!secret) {
    return res.status(500).json({ error: "APP_PASSWORD not configured on server" });
  }

  if (password === secret) {
    return res.status(200).json({ ok: true });
  }

  return res.status(401).json({ error: "Senha incorreta" });
}
