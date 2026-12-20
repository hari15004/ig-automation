module.exports = async (req, res) => {
  if (!process.env.ADMIN_PASSWORD || req.headers["x-admin-password"] !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Wrong password" });
  }
  try {
    const f = "id,caption,media_type,thumbnail_url,media_url,permalink,timestamp";
    const r = await fetch(`https://graph.facebook.com/v21.0/${process.env.IG_USER_ID}/media?fields=${f}&limit=24&access_token=${process.env.IG_ACCESS_TOKEN}`);
    const j = await r.json();
    if (!r.ok) return res.status(500).json({ error: (j.error && j.error.message) || "Meta error" });
    return res.status(200).json({ data: j.data || [] });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
};