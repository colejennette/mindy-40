import { store, json } from "../lib/shared.mjs";

export default async (req) => {
  // Open: Cole asked to remove the passcode for viewing (Dec 15). Delete still needs it.
  const s = store();
  const { blobs } = await s.list({ prefix: "meta/" });
  const metas = (await Promise.all(blobs.map((b) => s.get(b.key, { type: "json" })))).filter(Boolean);
  const { blobs: thumbs } = await s.list({ prefix: "thumb/" });
  const has = new Set(thumbs.map((b) => b.key.slice(6)));
  metas.forEach((m) => (m.hasThumb = has.has(m.id)));
  metas.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  return json({ videos: metas });
};

export const config = { path: "/api/admin/list" };
