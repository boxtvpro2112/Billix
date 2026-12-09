const ALLOWED = new Set(["girisimcilik", "Entrepreneur", "smallbusiness"]);
let tokenCache = { accessToken: "", expiresAt: 0 };

async function getRedditToken() {
  const clientId = process.env.REDDIT_CLIENT_ID;
  const clientSecret = process.env.REDDIT_CLIENT_SECRET;
  const userAgent = process.env.REDDIT_USER_AGENT;

  if (!clientId || !clientSecret || !userAgent) {
    const error = new Error("Reddit API ayarları eksik. Vercel ortam değişkenlerini kontrol edin.");
    error.code = "REDDIT_CONFIG_MISSING";
    throw error;
  }

  if (tokenCache.accessToken && Date.now() < tokenCache.expiresAt - 60000) {
    return tokenCache.accessToken;
  }

  const basic = Buffer.from(clientId + ":" + clientSecret).toString("base64");
  const response = await fetch("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    headers: {
      "Authorization": "Basic " + basic,
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": userAgent
    },
    body: "grant_type=client_credentials"
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    const error = new Error("Reddit OAuth doğrulaması başarısız oldu.");
    error.code = "REDDIT_OAUTH_FAILED";
    error.status = response.status;
    throw error;
  }

  tokenCache = {
    accessToken: data.access_token,
    expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000
  };
  return tokenCache.accessToken;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "s-maxage=180, stale-while-revalidate=300");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Yalnızca GET isteği destekleniyor." });

  const subreddit = String(req.query.subreddit || "");
  if (!ALLOWED.has(subreddit)) return res.status(400).json({ error: "Bu topluluk desteklenmiyor." });

  try {
    const accessToken = await getRedditToken();
    const upstream = await fetch(
      "https://oauth.reddit.com/r/" + encodeURIComponent(subreddit) + "/hot?limit=12&raw_json=1",
      {
        headers: {
          "Authorization": "Bearer " + accessToken,
          "Accept": "application/json",
          "User-Agent": process.env.REDDIT_USER_AGENT
        }
      }
    );

    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      return res.status(502).json({
        error: upstream.status === 403 || upstream.status === 401
          ? "Reddit OAuth erişimi reddedildi. API erişim iznini ve uygulama bilgilerini kontrol edin."
          : "Reddit API isteği başarısız oldu.",
        upstreamStatus: upstream.status
      });
    }

    const posts = (data?.data?.children || []).map(({ data: p }) => ({
      title: p.title || "Başlıksız gönderi",
      selftext: (p.selftext || "").slice(0, 500),
      permalink: p.permalink || "",
      score: Number(p.score || 0),
      num_comments: Number(p.num_comments || 0),
      created_utc: Number(p.created_utc || 0)
    }));

    return res.status(200).json({ subreddit, posts });
  } catch (error) {
    console.error("Billix Reddit OAuth error:", error);
    if (error.code === "REDDIT_CONFIG_MISSING") {
      return res.status(503).json({ error: error.message });
    }
    if (error.code === "REDDIT_OAUTH_FAILED") {
      return res.status(502).json({ error: "Reddit OAuth token alınamadı. Client ID, Client Secret ve Reddit API erişim iznini kontrol edin.", upstreamStatus: error.status });
    }
    return res.status(502).json({ error: "Reddit API bağlantısı şu anda kurulamıyor." });
  }
}
