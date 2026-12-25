module.exports = function handler(req, res) {
  const allowedOrigins = new Set([
    "capacitor://localhost",
    "http://localhost",
    "https://localhost",
    "https://billix-seven.vercel.app"
  ]);
  const origin = req.headers.origin;

  res.setHeader("Vary", "Origin");
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Max-Age", "86400");
    res.statusCode = 204;
    return res.end();
  }

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET, OPTIONS");
    res.statusCode = 405;
    return res.end(JSON.stringify({ error: "Method not allowed." }));
  }

  const url = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const anonKey = process.env.SUPABASE_ANON_KEY || "";
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) || !anonKey) {
    res.statusCode = 503;
    return res.end(JSON.stringify({ error: "Billix bağlantısı yapılandırılmamış." }));
  }

  res.statusCode = 200;
  return res.end(JSON.stringify({ url, anonKey }));
};
