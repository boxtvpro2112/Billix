module.exports = function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.statusCode = 405;
    return res.end(JSON.stringify({ error: "Method not allowed." }));
  }
  const url = (process.env.SUPABASE_URL || "").replace(/\\/$/, "");
  const anonKey = process.env.SUPABASE_ANON_KEY || "";
  if (!/^https:\/\/[a-z0-9-]+\\.supabase\\.co$/i.test(url) || !anonKey) {
    res.statusCode = 503;
    return res.end(JSON.stringify({ error: "Billix bağlantısı yapılandırılmamış." }));
  }
  res.statusCode = 200;
  return res.end(JSON.stringify({ url, anonKey }));
};
