// Temporary: list and remove the Dec 10 test entries. Removed after use.
import crypto from "node:crypto";
import { store, validId, json } from "../lib/shared.mjs";

const HASH = "484717ea242a1fa49d946fc6f6577160778d03dd3320ed112176405bd4e0438b";
const CUTOFF = "2026-12-11T00:00:00Z";

export default async (req) => {
  const url = new URL(req.url);
  const t = url.searchParams.get("t") || "";
  if (crypto.createHash("sha256").update(t).digest("hex") !== HASH) return json({ error: "no" }, 404);
  const s = store();
  const { blobs } = await s.list({ prefix: "meta/" });
  const metas = (await Promise.all(blobs.map((b) => s.get(b.key, { type: "json" })))).filter(Boolean);
  const del = (url.searchParams.get("del") || "").split(",").filter(Boolean);
  const removed = [];
  for (const id of del) {
    const m = metas.find((x) => x.id === id);
    if (!validId(id) || !m || !(m.createdAt < CUTOFF)) continue;
    const { blobs: ch } = await s.list({ prefix: `chunk/${id}/` });
    await Promise.all(ch.map((b) => s.delete(b.key)));
    await s.delete(`thumb/${id}`);
    await s.delete(`meta/${id}`);
    removed.push(id);
  }
  const left = removed.length ? metas.filter((m) => !removed.includes(m.id)) : metas;
  return json({
    removed,
    entries: left
      .sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""))
      .map((m) => ({ id: m.id, createdAt: m.createdAt, status: m.status, chunks: m.chunks,
        ...(m.createdAt < CUTOFF ? { name: m.name, clue: m.clue } : {}) })),
  });
};

export const config = { path: "/api/cleanup-tests" };
