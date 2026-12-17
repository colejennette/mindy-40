(() => {
  const $ = (id) => document.getElementById(id);
  const steps = ["details", "record", "review", "upload", "done"];
  const show = (name) => steps.forEach((s) => ($("step-" + s).hidden = s !== name));

  const CHUNK = 3 * 1024 * 1024;
  const MAX_SECONDS = 5 * 60;
  const MAX_FILE = 1100 * 1024 * 1024;

  let stream = null;
  let recorder = null;
  let parts = [];
  let facing = "user";
  let recording = false;
  let timerId = null;
  let seconds = 0;
  let wakeLock = null;
  let take = null; // { blob, mime, source, duration }
  let upload = null; // { id, token, next, total }
  let liveThumb = null; // jpeg Blob grabbed from the camera while recording

  // ---------- helpers ----------
  const nameEl = $("name"), notesEl = $("notes"), clueEl = $("clue");
  clueEl.value = localStorage.getItem("m40-clue") || "";
  const clueCount = () => ($("clue-count").textContent = clueEl.value.length);
  clueCount();
  clueEl.addEventListener("input", () => {
    if (/\n/.test(clueEl.value)) clueEl.value = clueEl.value.replace(/\s*\n\s*/g, " ");
    localStorage.setItem("m40-clue", clueEl.value); clueCount();
  });
  clueEl.addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(); });
  nameEl.value = localStorage.getItem("m40-name") || "";
  notesEl.value = localStorage.getItem("m40-notes") || "";
  nameEl.addEventListener("input", () => localStorage.setItem("m40-name", nameEl.value));
  notesEl.addEventListener("input", () => localStorage.setItem("m40-notes", notesEl.value));

  const ua = navigator.userAgent || "";
  if (/FBAN|FBAV|Instagram|Messenger|Line\/|Snapchat|TikTok|GSA\//i.test(ua)) $("inapp-warning").hidden = false;

  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const err = (el, msg) => { el.textContent = msg; el.hidden = !msg; };

  const pickMime = () => {
    if (!window.MediaRecorder) return null;
    const list = [
      "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
      "video/mp4;codecs=avc1,mp4a",
      "video/mp4",
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ];
    for (const m of list) { try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) {} }
    return "";
  };

  // ---------- thumbnails ----------
  const frameToJpeg = (video) => new Promise((resolve) => {
    try {
      const w = video.videoWidth, h = video.videoHeight;
      if (!w || !h) return resolve(null);
      const scale = Math.min(1, 640 / Math.max(w, h));
      const c = document.createElement("canvas");
      c.width = Math.round(w * scale); c.height = Math.round(h * scale);
      c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
      c.toBlob((b) => resolve(b && b.size > 2000 ? b : null), "image/jpeg", 0.8);
    } catch (e) { resolve(null); }
  });

  const thumbFromBlob = (blob) => new Promise((resolve) => {
    const v = document.createElement("video");
    let done = false;
    const finish = (b) => { if (done) return; done = true; clearTimeout(t); URL.revokeObjectURL(v.src); v.removeAttribute("src"); resolve(b); };
    const t = setTimeout(() => finish(null), 8000);
    v.muted = true; v.playsInline = true; v.preload = "auto";
    v.addEventListener("loadeddata", () => {
      const d = isFinite(v.duration) && v.duration > 0 ? v.duration : 2;
      v.currentTime = Math.min(1, d / 3);
    }, { once: true });
    v.addEventListener("seeked", async () => finish(await frameToJpeg(v)), { once: true });
    v.addEventListener("error", () => finish(null), { once: true });
    v.src = URL.createObjectURL(blob);
    v.load();
  });

  const needName = () => {
    if (!nameEl.value.trim()) {
      err($("details-error"), "Please add your name first so Mindy knows who it's from.");
      nameEl.focus();
      return false;
    }
    if (!clueEl.value.trim()) {
      err($("details-error"), "Please leave Mindy a clue. A word or short line she'd know is you.");
      clueEl.focus();
      return false;
    }
    err($("details-error"), "");
    return true;
  };

  // ---------- camera ----------
  async function openCamera() {
    stopCamera();
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    const v = $("preview");
    v.srcObject = stream;
    v.classList.toggle("mirror", facing === "user");
    try { await v.play(); } catch (e) {}
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      $("btn-flip").style.visibility = devices.filter((d) => d.kind === "videoinput").length > 1 ? "visible" : "hidden";
    } catch (e) {}
  }
  function stopCamera() {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
  }

  $("btn-camera").addEventListener("click", async () => {
    if (!needName()) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || pickMime() === null) {
      err($("details-error"), "This browser can't record here. Tap \"upload a video you already recorded\" below instead, or open the page in Safari or Chrome.");
      return;
    }
    $("prompter-text").textContent = notesEl.value.trim() || "No talking points added. Say hello to Mindy and share what's on your mind.";
    applyFont();
    show("record");
    try {
      await openCamera();
    } catch (e) {
      show("details");
      const denied = e && (e.name === "NotAllowedError" || e.name === "SecurityError");
      err($("details-error"), denied
        ? "We couldn't get to your camera. Allow camera and microphone access for this site in your browser settings, then try again. Or upload a video instead."
        : "We couldn't start your camera. Try again, or upload a video you already recorded.");
    }
  });

  $("btn-back").addEventListener("click", () => {
    if (recording) return;
    stopCamera();
    show("details");
  });

  $("btn-flip").addEventListener("click", async () => {
    if (recording) return;
    facing = facing === "user" ? "environment" : "user";
    try { await openCamera(); } catch (e) { facing = "user"; try { await openCamera(); } catch (e2) {} }
  });

  // notes size
  let font = Number(localStorage.getItem("m40-font")) || 22;
  const applyFont = () => { $("prompter-text").style.fontSize = font + "px"; localStorage.setItem("m40-font", font); };
  $("btn-smaller").addEventListener("click", () => { font = Math.max(14, font - 3); applyFont(); });
  $("btn-bigger").addEventListener("click", () => { font = Math.min(44, font + 3); applyFont(); });
  $("btn-hide-notes").addEventListener("click", () => {
    const p = $("prompter");
    p.classList.toggle("collapsed");
    $("btn-hide-notes").textContent = p.classList.contains("collapsed") ? "Show notes" : "Hide notes";
  });

  // ---------- recording ----------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  $("btn-record").addEventListener("click", async () => {
    if (recording) return stopRecording();
    if (!stream) return;
    const btn = $("btn-record");
    btn.disabled = true;
    $("btn-back").disabled = $("btn-flip").disabled = true;
    const cd = $("countdown");
    cd.hidden = false;
    for (const n of [3, 2, 1]) { cd.textContent = n; await sleep(900); }
    cd.hidden = true;
    startRecording();
    btn.disabled = false;
  });

  function startRecording() {
    const mime = pickMime();
    parts = [];
    try {
      const opts = { videoBitsPerSecond: 2500000, audioBitsPerSecond: 128000 };
      if (mime) opts.mimeType = mime;
      recorder = new MediaRecorder(stream, opts);
    } catch (e) {
      recorder = new MediaRecorder(stream);
    }
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) parts.push(e.data); };
    recorder.onstop = finishRecording;
    recorder.start(1000);
    recording = true;
    seconds = 0;
    $("btn-record").classList.add("recording");
    $("btn-record").setAttribute("aria-label", "Stop recording");
    $("rec-badge").hidden = false;
    $("timer").textContent = "0:00";
    $("record-hint").textContent = "Recording. Press stop when you're done.";
    liveThumb = null;
    setTimeout(async () => { if (recording) liveThumb = await frameToJpeg($("preview")); }, 1500);
    timerId = setInterval(() => {
      seconds++;
      $("timer").textContent = fmt(seconds);
      if (seconds >= MAX_SECONDS) stopRecording();
    }, 1000);
    if (navigator.wakeLock) navigator.wakeLock.request("screen").then((w) => (wakeLock = w)).catch(() => {});
  }

  function stopRecording() {
    if (!recording) return;
    recording = false;
    clearInterval(timerId);
    try { recorder.stop(); } catch (e) { finishRecording(); }
  }

  function finishRecording() {
    $("btn-record").classList.remove("recording");
    $("btn-record").setAttribute("aria-label", "Start recording");
    $("rec-badge").hidden = true;
    $("btn-back").disabled = $("btn-flip").disabled = false;
    $("record-hint").textContent = "Press record. A 3-second countdown starts first.";
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
    const mime = (recorder && recorder.mimeType) || pickMime() || "video/mp4";
    const blob = new Blob(parts, { type: mime.split(";")[0] });
    stopCamera();
    if (!blob.size) {
      show("details");
      err($("details-error"), "That recording came out empty. Please try again.");
      return;
    }
    setTake({ blob, mime, source: "camera", duration: seconds });
  }

  // ---------- review ----------
  function setTake(t) {
    take = t;
    upload = null;
    const pb = $("playback");
    if (pb.dataset.url) URL.revokeObjectURL(pb.dataset.url);
    const url = URL.createObjectURL(t.blob);
    pb.dataset.url = url;
    pb.src = url;
    show("review");
  }

  $("btn-redo").addEventListener("click", () => {
    $("playback").pause();
    if (take && take.source === "upload") { show("details"); return; }
    $("btn-camera").click();
  });

  // ---------- upload fallback ----------
  $("btn-upload-instead").addEventListener("click", () => { if (needName()) $("file-input").click(); });
  $("file-input").addEventListener("change", (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > MAX_FILE) { err($("details-error"), "That video is too large. Please keep it under about 5 minutes."); return; }
    setTake({ blob: f, mime: f.type || "video/mp4", source: "upload", duration: null });
  });

  // ---------- sending ----------
  $("btn-send").addEventListener("click", () => { $("playback").pause(); show("upload"); send(); });
  $("btn-retry").addEventListener("click", () => send());

  async function withRetry(fn, tries = 4) {
    let last;
    for (let i = 0; i < tries; i++) {
      try { return await fn(); } catch (e) { last = e; await sleep(1000 * (i + 1)); }
    }
    throw last;
  }

  async function send() {
    err($("upload-error"), "");
    $("btn-retry").hidden = true;
    const bar = $("progress-bar"), txt = $("progress-text");
    try {
      if (!upload) {
        const res = await withRetry(async () => {
          const r = await fetch("/api/start", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ name: nameEl.value.trim(), clue: clueEl.value.trim(), notes: notesEl.value, mime: take.mime, source: take.source }),
          });
          if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "start failed");
          return r.json();
        });
        upload = { id: res.id, token: res.token, next: 0, total: Math.ceil(take.blob.size / CHUNK) };
      }
      const { id, token, total } = upload;
      while (upload.next < total) {
        const n = upload.next;
        const slice = take.blob.slice(n * CHUNK, Math.min((n + 1) * CHUNK, take.blob.size));
        await withRetry(async () => {
          const r = await fetch(`/api/chunk?id=${id}&n=${n}&token=${token}`, {
            method: "PUT", headers: { "content-type": "application/octet-stream" }, body: slice,
          });
          if (!r.ok) throw new Error("chunk " + n + " failed");
        });
        upload.next++;
        const pct = Math.round((upload.next / total) * 100);
        bar.style.width = pct + "%";
        txt.textContent = `${pct}% sent`;
      }
      txt.textContent = "Finishing up…";
      await withRetry(async () => {
        const r = await fetch("/api/finish", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id, token, chunks: total, size: take.blob.size, duration: take.duration }),
        });
        if (!r.ok) throw new Error("finish failed");
      });
      try {
        const thumb = (take.source === "camera" && liveThumb) || (await thumbFromBlob(take.blob));
        if (thumb) await fetch(`/api/thumb?id=${id}&token=${token}`, { method: "PUT", headers: { "content-type": "image/jpeg" }, body: thumb });
      } catch (e) { /* thumbnail is optional */ }
      localStorage.removeItem("m40-notes");
      localStorage.removeItem("m40-clue");
      show("done");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      err($("upload-error"), "The connection dropped. Tap Try again and it will pick up where it left off.");
      $("btn-retry").hidden = false;
    }
  }

  $("btn-another").addEventListener("click", () => {
    take = null; upload = null;
    $("progress-bar").style.width = "0";
    notesEl.value = ""; clueEl.value = ""; clueCount();
    show("details");
  });

  window.addEventListener("beforeunload", (e) => {
    if (recording || (upload && !$("step-upload").hidden && $("btn-retry").hidden)) { e.preventDefault(); e.returnValue = ""; }
  });
})();
