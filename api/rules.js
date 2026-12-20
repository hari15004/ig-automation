const { db } = require("../lib/db");

module.exports = async (req, res) => {
  if (!process.env.ADMIN_PASSWORD || req.headers["x-admin-password"] !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Wrong password" });
  }
  try {
    if (req.method === "GET") {
      const rules = await db("rules?select=*&order=id.desc");
      const logs = await db("logs?select=*&order=id.desc&limit=30");
      return res.status(200).json({ rules, logs });
    }
    if (req.method === "POST") {
      const { keyword, public_reply, dm_text, media_id } = req.body || {};
      if (!keyword) return res.status(400).json({ error: "keyword required" });
      const row = await db("rules", {
        method: "POST",
        body: JSON.stringify({ keyword, public_reply, dm_text, media_id: media_id || null }),
      });
      return res.status(200).json(row);
    }
    if (req.method === "PATCH") {
      const { id, active } = req.body || {};
      const row = await db(`rules?id=eq.${Number(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ active }),
      });
      return res.status(200).json(row);
    }
    if (req.method === "DELETE") {
      const id = Number(req.query.id);
      await db(`rules?id=eq.${id}`, { method: "DELETE" });
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: "Method not allowed" });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
};
