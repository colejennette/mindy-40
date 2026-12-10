import { store, isAdmin, json } from "../lib/shared.mjs";

export default async (req) => {
  if (!isAdmin(req)) return json({ error: "Wrong passcode" }, 401);
  const s = store();
  const { blobs } = await s.list({ prefix: "meta/" });
  const metas = (await Promise.all(blobs.map((b) => s.get(b.key, { type: "json" })))).filter(Boolean);
  metas.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  return json({ videos: metas });
};

export const config = { path: "/api/admin/list" };
