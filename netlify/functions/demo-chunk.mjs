// Public, read-only: one part of a real finished video, for the /demo page.
import { store, validId, json, pad } from "../lib/shared.mjs";
const CUTOFF = "2026-12-11T00:00:00Z";

export default async (req) => {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  const n = Number(url.searchParams.get("n"));
  if (!validId(id) || !Number.isInteger(n) || n < 0) return json({ error: "bad request" }, 400);
  const s = store();
  const m = await s.get(`meta/${id}`, { type: "json" });
  if (!m || m.status !== "complete" || (m.createdAt || "") < CUTOFF || n >= m.chunks) return json({ error: "not found" }, 404);
  const data = await s.get(`chunk/${id}/${pad(n)}`, { type: "arrayBuffer" });
  if (!data) return json({ error: "not found" }, 404);
  return new Response(data, { headers: { "content-type": "application/octet-stream", "cache-control": "public, max-age=3600" } });
};

export const config = { path: "/api/demo/chunk" };
