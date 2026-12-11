const crypto = require("crypto");
const json = (res, status, data) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
};
const sha256 = value => crypto.createHash("sha256").update(value, "utf8").digest("hex");
const decodeClaims = token => {
  try { return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")); }
  catch { return null; }
};
module.exports = async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return json(res, 405, { error: "Method not allowed." }); }
  const base = process.env.SUPABASE_URL;
  const anon = process.env.SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !anon || !service) return json(res, 503, { error: "Recovery service is not configured." });
  const match = (req.headers.authorization || "").match(/^Bearer\s+(.+)$/i);
  if (!match) return json(res, 401, { error: "Authentication required." });
  try {
    const token = match[1];
    const claims = decodeClaims(token);
    const auth = await fetch(base + "/auth/v1/user", { headers: { apikey: anon, Authorization: "Bearer " + token } });
    if (!auth.ok) return json(res, 401, { error: "Invalid session." });
    const user = await auth.json();
    if (!user?.id || claims?.sub !== user.id) return json(res, 401, { error: "Could not verify account." });
    let body = req.body;
    if (typeof body === "string") body = JSON.parse(body || "{}");
    if (!body || typeof body !== "object") body = {};
    const headers = { apikey: service, Authorization: "Bearer " + service, "Content-Type": "application/json" };

    if (body.action === "generate") {
      if (claims.aal !== "aal2") return json(res, 403, { error: "Kurtarma kodu oluşturmak için önce Authenticator doğrulamasını tamamla." });
      const codes = Array.from({ length: 10 }, () => crypto.randomBytes(16).toString("hex").toUpperCase());
      const hashes = codes.map(code => sha256(code));
      const saved = await fetch(base + "/rest/v1/rpc/billix_replace_recovery_codes", {
        method: "POST", headers, body: JSON.stringify({ p_user_id: user.id, p_hashes: hashes })
      });
      if (!saved.ok) { console.error("Recovery code save failed:", await saved.text()); return json(res, 500, { error: "Kurtarma kodları kaydedilemedi. SQL kurulumunu kontrol et." }); }
      return json(res, 200, { ok: true, codes: codes.map(c => c.match(/.{1,8}/g).join("-")) });
    }

    if (body.action === "verify") {
      const normalized = String(body.code || "").replace(/-/g, "").trim().toUpperCase();
      if (!/^[0-9A-F]{32}$/.test(normalized)) return json(res, 400, { error: "Kurtarma kodu biçimi geçersiz." });
      const checked = await fetch(base + "/rest/v1/rpc/billix_consume_recovery_code", {
        method: "POST", headers, body: JSON.stringify({ p_user_id: user.id, p_hash: sha256(normalized) })
      });
      if (!checked.ok) { console.error("Recovery code verify failed:", await checked.text()); return json(res, 500, { error: "Kurtarma doğrulaması yapılamadı. SQL kurulumunu kontrol et." }); }
      const valid = await checked.json();
      return json(res, 200, { ok: true, valid: valid === true });
    }
    return json(res, 400, { error: "Unknown action." });
  } catch (error) {
    console.error("recovery-codes:", error);
    return json(res, 500, { error: "Recovery request could not be processed." });
  }
};
