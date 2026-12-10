import crypto from "node:crypto";
import { store, tokenFor, json } from "../lib/shared.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let body;
  try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const name = String(body.name || "").trim().slice(0, 120);
  const clue = String(body.clue || "").trim().slice(0, 80);
  const notes = String(body.notes || "").slice(0, 4000);
  const mime = String(body.mime || "video/webm").slice(0, 80);
  const source = body.source === "upload" ? "upload" : "camera";
  if (!name) return json({ error: "Please add your name." }, 400);
  const id = crypto.randomBytes(12).toString("hex");
  const ext = /mp4/.test(mime) ? "mp4" : /quicktime|mov/.test(mime) ? "mov" : /webm/.test(mime) ? "webm" : "mp4";
  const meta = { id, name, clue, notes, mime, ext, source, status: "uploading", createdAt: new Date().toISOString() };
  await store().setJSON(`meta/${id}`, meta);
  return json({ id, token: tokenFor(id) });
};

export const config = { path: "/api/start" };
