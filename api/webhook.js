const crypto = require("crypto");
const { db } = require("../lib/db");

const GRAPH = "https://graph.facebook.com/v21.0";
const TOKEN = process.env.IG_ACCESS_TOKEN;
const IG_ID = process.env.IG_USER_ID;
const MSG_ID = process.env.MESSAGES_ID || IG_ID;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pick = (t, u) => { const a = t.split("|").map((s) => s.trim()).filter(Boolean); return a[Math.floor(Math.random() * a.length)].replace(/\{user\}/g, u ? "@" + u : ""); };
module.exports.config = { api: { bodyParser: false } };

function readRaw(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function validSignature(raw, header) {
  if (!process.env.APP_SECRET) return false;
  if (!header) return false;
  const expected =
    "sha256=" +
    crypto.createHmac("sha256", process.env.APP_SECRET).update(raw).digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(header));
  } catch {
    return false;
  }
}

async function post(path, body) {
  const r = await fetch(path.startsWith("http") ? path : `${GRAPH}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(JSON.stringify(j));
  return j;
}

async function handleComment(c) {
  const commentId = c.id;
  const text = (c.text || "").toLowerCase();
  const username = c.from && c.from.username;
  const mid = c.media && c.media.id;
  if (!commentId) return;
  if (c.from && (c.from.id === IG_ID || c.from.username === "realtorvijay_")) return;

  const existing = await db(`logs?comment_id=eq.${encodeURIComponent(commentId)}&select=id`);
  if (existing && existing.length) return;

  const rules = await db("rules?active=eq.true&select=*");
  const hits = (rules || []).filter((r) => text.includes(r.keyword.toLowerCase()));
  const rule = hits.find((r) => r.media_id && r.media_id === mid) || hits.find((r) => !r.media_id);

  let result = "no_match";
  if (rule) {
    const out = [];
    try {
      if (rule.public_reply) {
        await sleep(1000 + Math.random() * 1000);
        await post(`${commentId}/replies?access_token=${TOKEN}`, { message: pick(rule.public_reply, username) });
        out.push("public_ok");
      }
    } catch (e) { out.push("public_fail:" + e.message.slice(0, 200)); }
    try {
      if (rule.dm_text) {
        await sleep(2000 + Math.random() * 2000);
        const dmRes = await post(`${GRAPH}/${MSG_ID}/messages?access_token=${TOKEN}`, {
          recipient: { comment_id: commentId },
          message: { text: pick(rule.dm_text, username) },
        });
        out.push("dm_ok:" + JSON.stringify(dmRes).slice(0, 150));
      }
    } catch (e) { out.push("dm_fail:" + e.message.slice(0, 200)); }
    result = out.join(" | ");
  }
  result += " | media:" + (mid || "none");

  await db("logs", {
    method: "POST",
    body: JSON.stringify({
      comment_id: commentId,
      username,
      comment_text: c.text,
      matched_keyword: rule ? rule.keyword : null,
      result,
    }),
  });
}

module.exports = async (req, res) => {
  if (req.method === "GET") {
    const q = req.query || {};
    if (q["hub.mode"] === "subscribe" && q["hub.verify_token"] === process.env.VERIFY_TOKEN) {
      return res.status(200).send(q["hub.challenge"]);
    }
    return res.status(403).send("Forbidden");
  }
  if (req.method !== "POST") return res.status(405).send("Method not allowed");

  const raw = await readRaw(req);
  if (!validSignature(raw, req.headers["x-hub-signature-256"])) {
    return res.status(401).send("Bad signature");
  }

  try {
    const body = JSON.parse(raw.toString("utf8"));
    for (const entry of body.entry || []) {
      for (const ch of entry.changes || []) {
        if (ch.field === "comments" && ch.value) await handleComment(ch.value);
      }
    }
  } catch (e) {
    console.error("webhook error", e.message);
  }
  return res.status(200).send("OK");
};