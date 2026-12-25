const { createHash } = require("node:crypto");

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));
const sendHtml = (res, status, html) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
  res.end(html);
};
const page = (title, message, form = "") => `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} - Billix</title></head>
<body style="margin:0;background:#080808;color:#f5f5f5;font-family:Arial,sans-serif;padding:24px 12px">
<main style="max-width:520px;margin:8vh auto;background:#151515;border:1px solid #333;border-radius:16px;padding:28px">
<div style="font-size:28px;font-weight:800;color:#facc15">billix</div><h2>${esc(title)}</h2><p style="line-height:1.7;color:#ddd">${esc(message)}</p>${form}
</main></body></html>`;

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

module.exports = async function handler(req, res) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const appUrl = (process.env.BILLIX_APP_URL || "").replace(/\/+$/, "");
  if (!supabaseUrl || !anonKey || !serviceKey || !appUrl) {
    return sendHtml(res, 503, page("İşlem kullanılamıyor", "Güvenlik doğrulama servisi şu anda yapılandırılmamış."));
  }

  try {
    let token = "";
    if (req.method === "GET") {
      token = String(req.query?.token || new URL(req.url, "https://billix.invalid").searchParams.get("token") || "");
    } else if (req.method === "POST") {
      if (req.body && typeof req.body === "object") {
        token = String(req.body.token || "");
      } else {
        const raw = String(req.body || "");
        const params = new URLSearchParams(raw);
        token = String(params.get("token") || "");
      }
    } else {
      res.setHeader("Allow", "GET, POST");
      return sendHtml(res, 405, page("Geçersiz istek", "Bu bağlantı yalnızca doğrulama sayfası için kullanılabilir."));
    }

    if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) {
      return sendHtml(res, 400, page("Bağlantı geçersiz", "Bu güvenlik bağlantısı geçerli değil. Billix hesabına giriş yaparak hesabının güvenliğini kontrol et."));
    }

    const tokenHash = sha256(token);
    if (req.method === "GET") {
      const rows = await rest(
        supabaseUrl, serviceKey,
        "security_login_confirmations?token_hash=eq." + tokenHash +
        "&select=decision,expires_at,used_at,event_id,user_id&limit=1"
      );
      const record = rows?.[0];
      if (!record || record.used_at || new Date(record.expires_at).getTime() <= Date.now()) {
        return sendHtml(res, 410, page("Bağlantı süresi dolmuş", "Bu bağlantı kullanılmış, geçersiz veya süresi dolmuş. Yeni bir giriş bildirimi bekleyebilir ya da Billix hesabını açabilirsin."));
      }
      const eventRows = await rest(
        supabaseUrl, serviceKey,
        "security_login_events?id=eq." + encodeURIComponent(record.event_id) +
        "&user_id=eq." + encodeURIComponent(record.user_id) +
        "&select=confirmation_status&limit=1"
      );
      if (!eventRows?.[0] || eventRows[0].confirmation_status !== "pending") {
        return sendHtml(res, 410, page("Bu giriş zaten yanıtlandı", "Bu giriş için daha önce bir doğrulama kararı verilmiş."));
      }
      const recognized = record.decision === "recognized";
      const label = recognized ? "Evet, bu giriş bendim" : "Hayır, bu giriş bana ait değil";
      const buttonColor = recognized ? "#facc15" : "#b91c1c";
      const buttonText = recognized ? "#111" : "#fff";
      const form = `<form method="POST" style="margin-top:24px"><input type="hidden" name="token" value="${esc(token)}"><button type="submit" style="border:0;border-radius:9px;padding:14px 18px;font-weight:700;font-size:15px;background:${buttonColor};color:${buttonText};cursor:pointer">${label}</button></form><p style="font-size:12px;color:#999;margin-top:22px">Güvenlik nedeniyle e-posta bağlantısını açmak tek başına işlem yapmaz. Devam etmek için yukarıdaki düğmeye bas.</p>`;
      return sendHtml(res, 200, page("Giriş doğrulaması", "Billix hesabına yapılan girişin sana ait olduğunu doğrulamak üzeresin. Devam etmek istediğine emin misin?", form));
    }

    const now = new Date().toISOString();
    const consumed = await rest(
      supabaseUrl, serviceKey,
      "security_login_confirmations?token_hash=eq." + tokenHash +
      "&used_at=is.null&expires_at=gt." + encodeURIComponent(now),
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ used_at: now })
      }
    );
    const record = consumed?.[0];
    if (!record) {
      return sendHtml(res, 410, page("Bağlantı kullanılamıyor", "Bu bağlantı daha önce kullanılmış, geçersiz veya süresi dolmuş."));
    }

    const status = record.decision === "recognized" ? "recognized" : "unrecognized";
    const updatedEvent = await rest(
      supabaseUrl, serviceKey,
      "security_login_events?id=eq." + encodeURIComponent(record.event_id) +
      "&user_id=eq." + encodeURIComponent(record.user_id) +
      "&confirmation_status=eq.pending",
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          confirmation_status: status,
          confirmed_at: now
        })
      }
    );
    if (!updatedEvent?.length) {
      return sendHtml(res, 409, page("Bu giriş zaten yanıtlandı", "Bu giriş için daha önce bir doğrulama kararı verilmiş. Diğer e-posta bağlantısı artık kullanılamaz."));
    }

    if (status === "recognized") {
      return sendHtml(res, 200, page("Giriş doğrulandı", "Teşekkürler. Bu girişin sana ait olduğunu kaydettik. Billix hesabını güvenle kullanmaya devam edebilirsin."));
    }

    // The user explicitly reported an unrecognized login. Trigger Supabase's password-recovery email.
    let recoverySent = false;
    try {
      const userResponse = await fetch(
        supabaseUrl + "/auth/v1/admin/users/" + encodeURIComponent(record.user_id),
        { headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey } }
      );
      if (userResponse.ok) {
        const account = await userResponse.json();
        if (account?.email) {
          const recoveryResponse = await fetch(
            supabaseUrl + "/auth/v1/recover?redirect_to=" + encodeURIComponent(appUrl + "/"),
            {
              method: "POST",
              headers: { apikey: anonKey, "Content-Type": "application/json" },
              body: JSON.stringify({ email: account.email })
            }
          );
          recoverySent = recoveryResponse.ok;
        }
      }
    } catch (error) {
      console.error("Security recovery email:", error);
    }

    const recoveryMessage = recoverySent
      ? "Şifre sıfırlama bağlantısını kayıtlı e-posta adresine gönderdik. E-postadaki adımları izle, yeni ve güçlü bir şifre belirle. Ardından Billix'te diğer oturumlarını sonlandır."
      : "Bu girişi sana ait değil olarak işaretledik. Billix hesabına güvenli bir cihazdan gir, şifreni hemen değiştir ve diğer oturumlarını sonlandır.";
    return sendHtml(res, 200, page("Giriş sana ait değil olarak işaretlendi", recoveryMessage));
  } catch (error) {
    console.error("security-confirm:", error);
    return sendHtml(res, 500, page("İşlem tamamlanamadı", "Güvenlik doğrulaması sırasında bir hata oluştu. Billix hesabına doğrudan giriş yaparak hesabının güvenliğini kontrol et."));
  }
};
