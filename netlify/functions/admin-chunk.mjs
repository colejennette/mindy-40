import { store, isAdmin, validId, json, pad } from "../lib/shared.mjs";

export default async (req) => {
  if (!isAdmin(req)) return json({ error: "Wrong passcode" }, 401);
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  const n = Number(url.searchParams.get("n"));
  if (!validId(id) || !Number.isInteger(n) || n < 0) return json({ error: "bad request" }, 400);
  const data = await store().get(`chunk/${id}/${pad(n)}`, { type: "arrayBuffer" });
  if (!data) return json({ error: "not found" }, 404);
  return new Response(data, {
    headers: { "content-type": "application/octet-stream", "cache-control": "private, max-age=3600" },
  });
};

export const config = { path: "/api/admin/chunk" };
