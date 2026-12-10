import { store, validToken, validId, json } from "../lib/shared.mjs";

const MAX = 600 * 1024;

export default async (req) => {
  if (req.method !== "PUT" && req.method !== "POST") return json({ error: "method" }, 405);
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  const token = url.searchParams.get("token");
  if (!validId(id) || !validToken(id, token)) return json({ error: "not allowed" }, 403);
  const s = store();
  if (!(await s.get(`meta/${id}`, { type: "json" }))) return json({ error: "missing" }, 404);
  const buf = await req.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > MAX) return json({ error: "bad size" }, 413);
  await s.set(`thumb/${id}`, buf);
  return json({ ok: true });
};

export const config = { path: "/api/thumb" };
