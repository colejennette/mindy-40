import { store, validToken, validId, json } from "../lib/shared.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let body;
  try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const { id, token } = body;
  if (!validId(id) || !validToken(id, token)) return json({ error: "not allowed" }, 403);
  const s = store();
  const meta = await s.get(`meta/${id}`, { type: "json" });
  if (!meta) return json({ error: "missing" }, 404);
  const { blobs } = await s.list({ prefix: `chunk/${id}/` });
  const chunks = Number(body.chunks);
  if (blobs.length !== chunks) return json({ error: `expected ${chunks} parts, found ${blobs.length}` }, 409);
  meta.status = "complete";
  meta.chunks = chunks;
  meta.size = Number(body.size) || null;
  meta.duration = Number(body.duration) || null;
  meta.completedAt = new Date().toISOString();
  await s.setJSON(`meta/${id}`, meta);
  return json({ ok: true });
};

export const config = { path: "/api/finish" };
