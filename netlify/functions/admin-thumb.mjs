import { store, isAdmin, validId, json } from "../lib/shared.mjs";

const MAX = 600 * 1024;

export default async (req) => {
  const id = new URL(req.url).searchParams.get("id");
  if (!validId(id)) return json({ error: "bad request" }, 400);
  const s = store();
  if (req.method === "POST" || req.method === "PUT") {
    if (!isAdmin(req)) return json({ error: "Wrong passcode" }, 401);
    const buf = await req.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > MAX) return json({ error: "bad size" }, 413);
    await s.set(`thumb/${id}`, buf);
    return json({ ok: true });
  }
  const data = await s.get(`thumb/${id}`, { type: "arrayBuffer" });
  if (!data) return json({ error: "not found" }, 404);
  return new Response(data, { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600" } });
};

export const config = { path: "/api/admin/thumb" };
