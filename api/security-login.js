const { randomBytes, createHash } = require("node:crypto");
const { isIP } = require("node:net");

const json = (res, status, data) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
};
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));
const sha256 = (value) => createHash("sha256").update(value).digest("hex");

async function rest(url, key, path, options = {}) {
  const response = await fetch(url + "/rest/v1/" + path, {
    ...options,
    headers: {
      apikey: key,
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  if (!response.ok) throw new Error("Supabase REST request failed: " + response.status + " " + text.slice(0, 300));
  return text ? JSON.parse(text) : null;
}

async function sendMail(publicKey, privateKey, from, to, subject, html, text) {
  const auth = Buffer.from(publicKey + ":" + privateKey).toString("base64");
  const response = await fetch("https://api.mailjet.com/v3.1/send", {
    method: "POST",
    headers: {
      Authorization: "Basic " + auth,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      Messages: [{
        From: { Email: from, Name: "Billix" },
        To: [{ Email: to }],
        Subject: subject,
        HTMLPart: html,
        TextPart: text
      }]
    })
  });
  if (!response.ok) {
    console.error("Mailjet notification failed:", response.status, (await response.text()).slice(0, 500));
    return false;
  }
  return true;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, 405, { error: "Method not allowed" });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return json(res, 503, { error: "Security tracking is not configured on the server." });
  }

  const auth = (req.headers.authorization || "").match(/^Bearer\s+(.+)$/i);
  if (!auth) return json(res, 401, { error: "Authentication required." });

  try {
    const userResponse = await fetch(supabaseUrl + "/auth/v1/user", {
      headers: { apikey: anonKey, Authorization: "Bearer " + auth[1] }
    });
    if (!userResponse.ok) return json(res, 401, { error: "Invalid session." });
    const user = await userResponse.json();
    if (!user?.id || !user?.email) return json(res, 401, { error: "Could not verify account." });

    const body = typeof req.body === "object" && req.body ? req.body : JSON.parse(req.body || "{}");
    const deviceId = String(body.deviceId || "");
    if (!/^[a-zA-Z0-9-]{12,100}$/.test(deviceId)) {
      return json(res, 400, { error: "Invalid device identifier." });
    }

    const deviceLabel = String(body.deviceLabel || "Unknown device").slice(0, 500);

    // Retain IP/device login history for 90 days; expired one-time tokens are cleaned as well.
    const retentionCutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const cleanupNow = new Date().toISOString();
    try {
      await rest(supabaseUrl, serviceKey,
        "security_login_events?created_at=lt." + encodeURIComponent(retentionCutoff),
        { method: "DELETE", headers: { Prefer: "return=minimal" } });
      await rest(supabaseUrl, serviceKey,
        "security_login_confirmations?expires_at=lt." + encodeURIComponent(cleanupNow),
        { method: "DELETE", headers: { Prefer: "return=minimal" } });
    } catch (cleanupError) {
      // Cleanup must never block a legitimate sign-in.
      console.warn("Security history cleanup skipped:", cleanupError.message);
    }

    // Prefer Vercel's server-provided real-IP header; validate before storing in an inet column.
    const rawIp = String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "")
      .split(",")[0].trim();
    const ip = isIP(rawIp) ? rawIp : null;
    const headers = { Prefer: "return=representation" };

    const history = await rest(
      supabaseUrl, serviceKey,
      "security_login_events?user_id=eq." + encodeURIComponent(user.id) +
      "&select=device_id,ip_address,created_at&order=created_at.desc&limit=30"
    );

    const newDevice = history.length > 0 && !history.some((item) => item.device_id === deviceId);
    const ipChanged = Boolean(
      history.length > 0 && history[0].ip_address && ip &&
      history[0].ip_address !== ip
    );
    const suspicious = Boolean(newDevice || ipChanged);

    const inserted = await rest(
      supabaseUrl, serviceKey, "security_login_events",
      {
        method: "POST",
        headers,
        body: JSON.stringify([{
          user_id: user.id,
          device_id: deviceId,
          device_label: deviceLabel,
          ip_address: ip,
          user_agent: deviceLabel,
          is_suspicious: suspicious,
          confirmation_status: suspicious ? "pending" : "not_required"
        }])
      }
    );
    const event = inserted?.[0];
    if (!event?.id) throw new Error("Security event was not returned by Supabase.");

    let emailSent = false;
    const publicKey = process.env.MJ_APIKEY_PUBLIC;
    const privateKey = process.env.MJ_APIKEY_PRIVATE;
    const from = process.env.BILLIX_EMAIL_FROM;
    const appUrl = (process.env.BILLIX_APP_URL || "").replace(/\/+$/, "");

    if (suspicious && publicKey && privateKey && from && appUrl) {
      const yesToken = randomBytes(32).toString("base64url");
      const noToken = randomBytes(32).toString("base64url");
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

      await rest(
        supabaseUrl, serviceKey, "security_login_confirmations",
        {
          method: "POST",
          body: JSON.stringify([
            {
              user_id: user.id,
              event_id: event.id,
              token_hash: sha256(yesToken),
              decision: "recognized",
              expires_at: expiresAt
            },
            {
              user_id: user.id,
              event_id: event.id,
              token_hash: sha256(noToken),
              decision: "unrecognized",
              expires_at: expiresAt
            }
          ])
        }
      );

      const yesUrl = appUrl + "/api/security-confirm?token=" + encodeURIComponent(yesToken);
      const noUrl = appUrl + "/api/security-confirm?token=" + encodeURIComponent(noToken);
      const reasons = [newDevice ? "Yeni cihaz" : "", ipChanged ? "Yeni IP adresi" : ""]
        .filter(Boolean).join(" ve ");
      const time = new Date().toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" });
      const safeIp = esc(ip || "Belirlenemedi");
      const safeDevice = esc(deviceLabel);
      const yesHref = esc(yesUrl);
      const noHref = esc(noUrl);

      const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"></head>
      <body style="margin:0;background:#080808;color:#f5f5f5;font-family:Arial,sans-serif;padding:28px 12px">
      <div style="max-width:560px;margin:auto;background:#151515;border:1px solid #333;border-radius:16px;padding:28px">
      <div style="font-size:26px;font-weight:800;color:#facc15">billix</div>
      <h2 style="color:#fff">Şüpheli giriş bildirimi</h2>
      <p>Hesabında <b>${esc(reasons)}</b> ile yeni bir giriş algıladık.</p>
      <div style="background:#202020;border-radius:10px;padding:16px;line-height:1.8">
      <b>Zaman:</b> ${esc(time)} (Türkiye saati)<br>
      <b>IP adresi:</b> ${safeIp}<br>
      <b>Cihaz / tarayıcı:</b><br>${safeDevice}
      </div>
      <p style="margin-top:22px">Bu giriş sana mı ait?</p>
      <p><a href="${yesHref}" style="display:inline-block;background:#facc15;color:#111;text-decoration:none;font-weight:700;padding:13px 18px;border-radius:9px;margin:4px">Evet, bendim</a></p>
      <p><a href="${noHref}" style="display:inline-block;background:#b91c1c;color:#fff;text-decoration:none;font-weight:700;padding:13px 18px;border-radius:9px;margin:4px">Hayır, ben değildim</a></p>
      <p style="color:#aaa;font-size:12px;line-height:1.6;margin-top:24px">Bağlantılar 1 saat geçerlidir ve yalnızca bir kez kullanılabilir. Bağlantıya tıklamak tek başına karar vermez; açılan sayfada ayrıca onay vermen gerekir. Bu girişi sen yapmadıysan hesabını güvene almak için şifre sıfırlama adımlarını izle.</p>
      </div></body></html>`;

      const text = [
        "Billix güvenlik bildirimi",
        "Hesabında " + reasons + " ile bir giriş algılandı.",
        "Zaman: " + time + " (Türkiye saati)",
        "IP adresi: " + (ip || "Belirlenemedi"),
        "Cihaz / tarayıcı: " + deviceLabel,
        "Bu giriş sana ait mi?",
        "Evet, bendim: " + yesUrl,
        "Hayır, ben değildim: " + noUrl,
        "Bağlantılar 1 saat geçerlidir ve tek kullanımlıktır."
      ].join("\\n");

      emailSent = await sendMail(publicKey, privateKey, from, user.email,
        "Billix: Şüpheli giriş bildirimi", html, text);
    }

    return json(res, 200, { ok: true, suspicious, newDevice, ipChanged, emailSent });
  } catch (error) {
    console.error("security-login:", error);
    return json(res, 500, { error: "Security notification could not be processed." });
  }
};
