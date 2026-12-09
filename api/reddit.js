const ALLOWED = new Set(["girisimcilik", "Entrepreneur", "smallbusiness"]);

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "s-maxage=180, stale-while-revalidate=300");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Yalnızca GET isteği destekleniyor." });

  const subreddit = String(req.query.subreddit || "");
  if (!ALLOWED.has(subreddit)) return res.status(400).json({ error: "Bu topluluk desteklenmiyor." });

  const url = "https://www.reddit.com/r/" + encodeURIComponent(subreddit) + "/hot.json?limit=12&raw_json=1";
  try {
    const upstream = await fetch(url, {
      headers: {
        "Accept": "application/json",
        "User-Agent": "web:BillixFinance:1.0 (Reddit community feed)"
      }
    });

    if (!upstream.ok) {
      return res.status(502).json({
        error: "Reddit gönderileri şu anda Reddit tarafından engellendi.",
        upstreamStatus: upstream.status
      });
    }

    const data = await upstream.json();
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
    console.error("Billix Reddit proxy error:", error);
    return res.status(502).json({ error: "Reddit akışına şu anda ulaşılamıyor." });
  }
}
