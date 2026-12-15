import { store, validId, json, pad } from "../lib/shared.mjs";

export default async (req) => {
  // Open: Cole asked to remove the passcode for viewing (Dec 15). Delete still needs it.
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
