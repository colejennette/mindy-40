import { store, isAdmin, validId, json } from "../lib/shared.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!isAdmin(req)) return json({ error: "Wrong passcode" }, 401);
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!validId(id)) return json({ error: "bad request" }, 400);
  const s = store();
  const { blobs } = await s.list({ prefix: `chunk/${id}/` });
  await Promise.all(blobs.map((b) => s.delete(b.key)));
  await s.delete(`thumb/${id}`);
  await s.delete(`meta/${id}`);
  return json({ ok: true, removed: blobs.length });
};

export const config = { path: "/api/admin/delete" };
