import { store, validToken, validId, json, pad, MAX_CHUNKS, MAX_CHUNK_BYTES } from "../lib/shared.mjs";

export default async (req) => {
  if (req.method !== "PUT" && req.method !== "POST") return json({ error: "method" }, 405);
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  const n = Number(url.searchParams.get("n"));
  const token = url.searchParams.get("token");
  if (!validId(id) || !validToken(id, token)) return json({ error: "not allowed" }, 403);
  if (!Number.isInteger(n) || n < 0 || n >= MAX_CHUNKS) return json({ error: "bad chunk" }, 400);
  const buf = await req.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > MAX_CHUNK_BYTES) return json({ error: "bad size" }, 413);
  await store().set(`chunk/${id}/${pad(n)}`, buf);
  return json({ ok: true, n, bytes: buf.byteLength });
};

export const config = { path: "/api/chunk" };
