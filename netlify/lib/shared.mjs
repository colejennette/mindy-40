import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

export const store = () => getStore({ name: "mindy40-videos", consistency: "strong" });

const secret = () => process.env.UPLOAD_SECRET || "";
export const tokenFor = (id) =>
  crypto.createHmac("sha256", secret()).update(id).digest("hex").slice(0, 40);

export const validToken = (id, token) => {
  if (!id || !token || !secret()) return false;
  const a = Buffer.from(tokenFor(id));
  const b = Buffer.from(String(token));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

export const isAdmin = (req) => {
  const url = new URL(req.url);
  const key = req.headers.get("x-admin-key") || url.searchParams.get("key") || "";
  const want = process.env.ADMIN_KEY || "";
  if (!want || !key) return false;
  const a = Buffer.from(want);
  const b = Buffer.from(key);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export const validId = (id) => typeof id === "string" && /^[a-f0-9]{24}$/.test(id);
export const pad = (n) => String(n).padStart(4, "0");
export const MAX_CHUNKS = 400;
export const MAX_CHUNK_BYTES = 3.5 * 1024 * 1024;
