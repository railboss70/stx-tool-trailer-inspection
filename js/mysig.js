// Signature options shared with the STX Daily Report app:
//   • Pick a style — the name drawn in one of 4 signature fonts
//   • My signature — a photo of the real signature on paper, cropped with
//     4 corners and cleaned into dark ink on a see-through background
// Ported from railboss70/stx-daily-summary (docs/app.js) so both apps sign the same way.
(function () {
  "use strict";

  // Same fonts and ids as the Daily Report app (fonts ship with the app, so they work offline).
  const SIG_STYLES = [
    { id: "classic", label: "Classic", family: "STX Sig Classic", scale: 1 },
    { id: "formal", label: "Formal", family: "STX Sig Formal", scale: 1.05 },
    { id: "bold", label: "Bold", family: "STX Sig Bold", scale: 1 },
    { id: "pen", label: "Handwritten", family: "STX Sig Pen", scale: 0.8 },
  ];

  // Where the Daily Report app keeps its settings. Both apps are served from
  // railboss70.github.io, so on the same phone/browser this app can read it.
  const DAILY_KEY = "stx-dps-pages-v1";

  function dailySignature() {
    try {
      const raw = JSON.parse(localStorage.getItem(DAILY_KEY) || "null");
      const s = raw && raw.settings;
      const url = s && typeof s.mySig === "string" && s.mySig.startsWith("data:image/") ? s.mySig : "";
      return url ? { url, name: String(s.defaultName || "").trim() } : null;
    } catch (e) {
      return null;
    }
  }

  // Draw the name in the chosen style on a wide transparent canvas (5:1) and use it as the signature.
  async function renderTypedSig(name, styleId) {
    const st = SIG_STYLES.find((x) => x.id === styleId);
    name = String(name || "").trim();
    if (!st || !name) return "";
    try { await document.fonts.load('80px "' + st.family + '"', name); } catch (e) { /* fall back */ }
    const W = 1200, H = 240;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d");
    let size = Math.round(150 * st.scale);
    ctx.font = size + 'px "' + st.family + '", cursive';
    const maxW = W - 40;
    const w = ctx.measureText(name).width;
    if (w > maxW) { size = Math.floor(size * maxW / w); ctx.font = size + 'px "' + st.family + '", cursive'; }
    ctx.fillStyle = "#142033";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(name, 20, Math.round(H * 0.68));
    return c.toDataURL("image/png");
  }

  // Turn a photo of ink on paper into dark ink on a transparent background,
  // trimmed to the signature. Lighting is evened out first so shadows drop away.
  function sigFromCanvas(src) {
    const W = src.width, H = src.height;
    const ctx = src.getContext("2d");
    const d = ctx.getImageData(0, 0, W, H).data;
    const gray = new Float32Array(W * H);
    for (let i = 0, j = 0; j < gray.length; i += 4, j += 1) gray[j] = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
    const B = Math.max(16, Math.round(Math.max(W, H) / 30));
    const bw = Math.ceil(W / B), bh = Math.ceil(H / B);
    const bg = new Float32Array(bw * bh);
    for (let by = 0; by < bh; by += 1) {
      for (let bx = 0; bx < bw; bx += 1) {
        const vals = [];
        for (let yy = by * B; yy < Math.min(H, (by + 1) * B); yy += 2) {
          for (let xx = bx * B; xx < Math.min(W, (bx + 1) * B); xx += 2) vals.push(gray[yy * W + xx]);
        }
        vals.sort((m, n) => m - n);
        bg[by * bw + bx] = vals.length ? vals[Math.floor(vals.length * 0.9)] : 255;
      }
    }
    const at = (x, y) => Math.max(40, bg[Math.min(bh - 1, Math.max(0, y)) * bw + Math.min(bw - 1, Math.max(0, x))]);
    const alpha = new Uint8ClampedArray(W * H);
    for (let y = 0; y < H; y += 1) {
      const fy = Math.max(0, Math.min(bh - 1, y / B - 0.5)), y0 = Math.floor(fy), ty = fy - y0;
      for (let x = 0; x < W; x += 1) {
        const fx = Math.max(0, Math.min(bw - 1, x / B - 0.5)), x0 = Math.floor(fx), tx = fx - x0;
        const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
        const bot = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
        const dark = 1 - gray[y * W + x] / (top + (bot - top) * ty);
        const a = (dark - 0.14) / 0.3;
        alpha[y * W + x] = a <= 0 ? 0 : a >= 1 ? 255 : Math.round(a * 255);
      }
    }
    // Drop dark areas that touch the edge of the crop (desk, paper edge, shadows).
    const stack = new Int32Array(W * H);
    let sp = 0;
    const seed = (i) => { if (alpha[i] > 30) { alpha[i] = 0; stack[sp++] = i; } };
    for (let x = 0; x < W; x += 1) { seed(x); seed((H - 1) * W + x); }
    for (let y = 0; y < H; y += 1) { seed(y * W); seed(y * W + W - 1); }
    while (sp > 0) {
      const i = stack[--sp];
      const x = i % W, y = (i - x) / W;
      if (x > 0) seed(i - 1);
      if (x < W - 1) seed(i + 1);
      if (y > 0) seed(i - W);
      if (y < H - 1) seed(i + W);
    }
    // Trim to rows and columns that hold real ink (ignores stray specks).
    const minInk = Math.max(2, Math.round(Math.min(W, H) / 400));
    const rows = new Uint32Array(H), cols = new Uint32Array(W);
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (alpha[y * W + x] > 90) { rows[y] += 1; cols[x] += 1; }
    let y0 = 0, y1 = H - 1, x0 = 0, x1 = W - 1;
    while (y0 < H && rows[y0] < minInk) y0 += 1;
    while (y1 > y0 && rows[y1] < minInk) y1 -= 1;
    while (x0 < W && cols[x0] < minInk) x0 += 1;
    while (x1 > x0 && cols[x1] < minInk) x1 -= 1;
    if (y0 >= H || x0 >= W || x1 - x0 < 10 || y1 - y0 < 5) return "";
    const pad = Math.round(Math.max(W, H) / 60);
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
    const k = Math.min(1, 1000 / cw);
    const ink = document.createElement("canvas");
    ink.width = cw; ink.height = ch;
    const ictx = ink.getContext("2d");
    const id = ictx.createImageData(cw, ch);
    for (let y = 0; y < ch; y += 1) {
      for (let x = 0; x < cw; x += 1) {
        const o = (y * cw + x) * 4;
        id.data[o] = 20; id.data[o + 1] = 32; id.data[o + 2] = 51;
        id.data[o + 3] = alpha[(y + y0) * W + (x + x0)];
      }
    }
    ictx.putImageData(id, 0, 0);
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(cw * k)); out.height = Math.max(1, Math.round(ch * k));
    const octx = out.getContext("2d");
    octx.imageSmoothingQuality = "high";
    octx.drawImage(ink, 0, 0, out.width, out.height);
    return out.toDataURL("image/png");
  }

  // Perspective-correct the chosen 4 corners into a flat rectangle (like a document scanner).
  function warpQuad(img, p, maxEdge) {
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    let W = Math.max(dist(p[0], p[1]), dist(p[3], p[2]));
    let H = Math.max(dist(p[0], p[3]), dist(p[1], p[2]));
    const sc = Math.min(1, maxEdge / Math.max(W, H));
    W = Math.max(1, Math.round(W * sc));
    H = Math.max(1, Math.round(H * sc));
    const src = document.createElement("canvas");
    src.width = img.naturalWidth || img.width;
    src.height = img.naturalHeight || img.height;
    const sctx = src.getContext("2d");
    sctx.drawImage(img, 0, 0);
    const sd = sctx.getImageData(0, 0, src.width, src.height).data;
    const sw = src.width, sh = src.height;
    const x0 = p[0].x, y0 = p[0].y, x1 = p[1].x, y1 = p[1].y, x2 = p[2].x, y2 = p[2].y, x3 = p[3].x, y3 = p[3].y;
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    let a, b, c, d, e, f, g, h;
    if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) {
      a = x1 - x0; b = x2 - x1; c = x0; d = y1 - y0; e = y2 - y1; f = y0; g = 0; h = 0;
    } else {
      const den = dx1 * dy2 - dx2 * dy1;
      g = (dx3 * dy2 - dx2 * dy3) / den;
      h = (dx1 * dy3 - dx3 * dy1) / den;
      a = x1 - x0 + g * x1; b = x3 - x0 + h * x3; c = x0;
      d = y1 - y0 + g * y1; e = y3 - y0 + h * y3; f = y0;
    }
    const out = document.createElement("canvas");
    out.width = W;
    out.height = H;
    const octx = out.getContext("2d");
    const od = octx.createImageData(W, H);
    const o = od.data;
    for (let vy = 0; vy < H; vy += 1) {
      const v = (vy + 0.5) / H;
      for (let ux = 0; ux < W; ux += 1) {
        const u = (ux + 0.5) / W;
        const z = g * u + h * v + 1;
        let sx = (a * u + b * v + c) / z;
        let sy = (d * u + e * v + f) / z;
        sx = Math.max(0, Math.min(sw - 1.001, sx - 0.5));
        sy = Math.max(0, Math.min(sh - 1.001, sy - 0.5));
        const ix = sx | 0, iy = sy | 0, fx = sx - ix, fy = sy - iy;
        const i00 = (iy * sw + ix) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
        const oi = (vy * W + ux) * 4;
        for (let ch = 0; ch < 3; ch += 1) {
          const top = sd[i00 + ch] + (sd[i10 + ch] - sd[i00 + ch]) * fx;
          const bot = sd[i01 + ch] + (sd[i11 + ch] - sd[i01 + ch]) * fx;
          o[oi + ch] = top + (bot - top) * fy;
        }
        o[oi + 3] = 255;
      }
    }
    octx.putImageData(od, 0, 0);
    return out;
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("image"));
      img.src = src;
    });
  }

  // Shrink a camera photo before cropping (keeps memory low on phones).
  async function prepPhoto(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      const sc = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * sc));
      c.height = Math.max(1, Math.round(img.naturalHeight * sc));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return c;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // Full-screen crop: drag 4 corners around the signature, rotate if needed.
  // Resolves with the cleaned signature (PNG data URL), or "" if cancelled.
  function cropSignature(file, toast) {
    return new Promise(async (resolve) => {
      let src;
      try { src = await prepPhoto(file); } catch (e) { toast("Couldn't open that photo."); resolve(""); return; }
      const defaults = (w, h) => [{ x: w * 0.06, y: h * 0.06 }, { x: w * 0.94, y: h * 0.06 }, { x: w * 0.94, y: h * 0.94 }, { x: w * 0.06, y: h * 0.94 }];
      const cs = { img: src, corners: defaults(src.width, src.height), drag: -1, scale: 1, dpr: 1 };
      const ov = document.createElement("div");
      ov.id = "crop";
      document.body.appendChild(ov);
      document.body.style.overflow = "hidden";
      const finish = (url) => {
        ov.remove();
        document.body.style.overflow = "";
        window.removeEventListener("resize", layout);
        resolve(url);
      };

      function layout() {
        ov.innerHTML = '<div class="crop-top"><b>My signature</b><span>Drag the 4 corners around your signature. Leave a little space so no part of it touches the edge.</span></div>' +
          '<div class="crop-stage"><canvas id="cropCanvas"></canvas></div>' +
          '<div class="crop-tools"><button type="button" class="btn btn-crop" data-crop="rotate">Rotate ↻</button>' +
          '<button type="button" class="btn btn-crop" data-crop="reset">Reset corners</button></div>' +
          '<div class="crop-nav"><button type="button" class="btn btn-crop" data-crop="cancel">Cancel</button>' +
          '<button type="button" class="btn btn-gold" data-crop="save">Use this signature</button></div>';
        const canvas = ov.querySelector("#cropCanvas");
        const iw = cs.img.width, ih = cs.img.height;
        const maxW = Math.min(window.innerWidth, 560) - 24;
        const maxH = Math.max(200, window.innerHeight - 240);
        cs.scale = Math.min(maxW / iw, maxH / ih);
        cs.dpr = window.devicePixelRatio || 1;
        canvas.style.width = Math.round(iw * cs.scale) + "px";
        canvas.style.height = Math.round(ih * cs.scale) + "px";
        canvas.width = Math.round(iw * cs.scale * cs.dpr);
        canvas.height = Math.round(ih * cs.scale * cs.dpr);
        draw();
        const toImg = (ev) => {
          const r = canvas.getBoundingClientRect();
          return { x: (ev.clientX - r.left) / cs.scale, y: (ev.clientY - r.top) / cs.scale };
        };
        canvas.addEventListener("pointerdown", (ev) => {
          ev.preventDefault();
          const pt = toImg(ev);
          let best = -1, bd = Infinity;
          cs.corners.forEach((c, i) => { const dd = Math.hypot(c.x - pt.x, c.y - pt.y); if (dd < bd) { bd = dd; best = i; } });
          if (bd * cs.scale < 60) { cs.drag = best; canvas.setPointerCapture(ev.pointerId); }
        });
        canvas.addEventListener("pointermove", (ev) => {
          if (cs.drag < 0) return;
          ev.preventDefault();
          const pt = toImg(ev);
          cs.corners[cs.drag] = { x: Math.max(0, Math.min(iw, pt.x)), y: Math.max(0, Math.min(ih, pt.y)) };
          draw();
        });
        const end = () => { cs.drag = -1; draw(); };
        canvas.addEventListener("pointerup", end);
        canvas.addEventListener("pointercancel", end);
        ov.querySelectorAll("[data-crop]").forEach((b) => b.addEventListener("click", () => act(b.dataset.crop)));
      }

      function draw() {
        const canvas = ov.querySelector("#cropCanvas");
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        const k = cs.scale * cs.dpr;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(cs.img, 0, 0, canvas.width, canvas.height);
        ctx.setTransform(k, 0, 0, k, 0, 0);
        const c = cs.corners;
        const quad = () => { ctx.moveTo(c[0].x, c[0].y); ctx.lineTo(c[1].x, c[1].y); ctx.lineTo(c[2].x, c[2].y); ctx.lineTo(c[3].x, c[3].y); ctx.closePath(); };
        ctx.beginPath();
        ctx.rect(0, 0, cs.img.width, cs.img.height);
        quad();
        ctx.fillStyle = "rgba(7,21,37,0.6)";
        ctx.fill("evenodd");
        ctx.beginPath();
        quad();
        ctx.lineWidth = 2.5 / k;
        ctx.strokeStyle = "#c49a36";
        ctx.stroke();
        c.forEach((pt, i) => {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, (cs.drag === i ? 16 : 12) / k, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(196,154,54,0.35)";
          ctx.fill();
          ctx.lineWidth = 3 / k;
          ctx.strokeStyle = "#fff";
          ctx.stroke();
        });
      }

      function act(a) {
        if (a === "cancel") { finish(""); return; }
        if (a === "reset") { cs.corners = defaults(cs.img.width, cs.img.height); draw(); return; }
        if (a === "rotate") {
          const c = document.createElement("canvas");
          c.width = cs.img.height;
          c.height = cs.img.width;
          const ctx = c.getContext("2d");
          ctx.translate(c.width, 0);
          ctx.rotate(Math.PI / 2);
          ctx.drawImage(cs.img, 0, 0);
          cs.img = c;
          cs.corners = defaults(c.width, c.height);
          layout();
          return;
        }
        if (a === "save") {
          const btn = ov.querySelector('[data-crop="save"]');
          btn.disabled = true;
          btn.textContent = "Cleaning up…";
          setTimeout(() => {
            let url = "";
            try { url = sigFromCanvas(warpQuad(cs.img, cs.corners, 1600)); } catch (e) { url = ""; }
            if (!url) {
              btn.disabled = false;
              btn.textContent = "Use this signature";
              toast("Couldn't find a signature. Use dark pen on white paper and crop close around it.");
              return;
            }
            finish(url);
          }, 30);
        }
      }

      window.addEventListener("resize", layout);
      layout();
    });
  }

  window.STX_Sig = { SIG_STYLES, renderTypedSig, sigFromCanvas, warpQuad, cropSignature, dailySignature };
})();
