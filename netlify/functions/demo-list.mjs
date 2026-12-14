// Public, read-only: real finished videos for the /demo page. No names, clues or notes.
import { store, json } from "../lib/shared.mjs";
export const CUTOFF = "2026-12-11T00:00:00Z";

export default async () => {
  const s = store();
  const { blobs } = await s.list({ prefix: "meta/" });
  const metas = (await Promise.all(blobs.map((b) => s.get(b.key, { type: "json" })))).filter(Boolean);
  const videos = metas
    .filter((m) => m.status === "complete" && m.chunks > 0 && (m.createdAt || "") >= CUTOFF)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((m) => ({ id: m.id, chunks: m.chunks, ext: m.ext }));
  return json({ videos });
};

export const config = { path: "/api/demo/list" };
