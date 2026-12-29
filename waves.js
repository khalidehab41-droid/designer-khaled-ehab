/* The organic background behind the hero: soft liquid shapes that sit still.
   Nothing moves on its own. The shapes swell towards the pointer while it moves
   over the hero and settle back the moment it stops or leaves, then the loop
   stops entirely, so an untouched page is a still picture.
   Reduced motion gets the still picture and no pointer response. */
(() => {
  "use strict";
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function init(cv, LIGHT, DARK) {
  const ctx = cv.getContext("2d", { alpha: true });
  if (!ctx) return;

  const STEP = 5; // one field pixel per five css pixels

  let W = 0;
  let H = 0;
  let cw = 0;
  let ch = 0;
  let ar = 1;
  let narrow = 1;
  let buf = null;
  let bctx = null;
  let img = null;

  // the pointer's pull: where it is, how strongly it is pushing, and where it is heading
  const pull = { x: 0.5, y: 0.5, e: 0, on: false };
  let raf = 0;

  const blobsA = [];
  const blobsB = [];
  const rnd = (a, b) => a + Math.random() * (b - a);
  for (let i = 0; i < 11; i++) {
    blobsA.push({ x: rnd(0.05, 0.95), y: rnd(0.05, 0.95), r: rnd(0.075, 0.16), ph: rnd(0, 6.28) });
  }
  for (let i = 0; i < 8; i++) {
    blobsB.push({ x: rnd(0.05, 0.95), y: rnd(0.05, 0.95), r: rnd(0.07, 0.15), ph: rnd(0, 6.28) });
  }

  function resize() {
    const r = cv.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    cw = Math.max(2, Math.ceil(W / STEP));
    ch = Math.max(2, Math.ceil(H / STEP));
    cv.width = Math.round(W * Math.min(1.5, window.devicePixelRatio || 1));
    cv.height = Math.round(H * Math.min(1.5, window.devicePixelRatio || 1));
    buf = document.createElement("canvas");
    buf.width = cw;
    buf.height = ch;
    bctx = buf.getContext("2d");
    img = bctx.createImageData(cw, ch);
    ar = Math.min(2.5, Math.max(0.4, H / Math.max(1, W)));
    narrow = W < 720 ? 0.52 : 1;
  }

  /** The field of one set of blobs at a point, plus the swell from the pointer. */
  function field(list, px, py) {
    let sum = 0;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      const dx = px - b.x;
      const dy = (py - b.y) * ar;
      sum += (b.r * b.r) / (dx * dx + dy * dy + 0.0004);
    }
    if (pull.e > 0.002) {
      const dx = px - pull.x;
      const dy = (py - pull.y) * ar;
      const r = 0.05 + 0.05 * pull.e;
      sum += (r * r * pull.e * 1.15) / (dx * dx + dy * dy + 0.0004);
    }
    return sum;
  }

  const smooth = (e0, e1, x) => {
    const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return k * k * (3 - 2 * k);
  };

  function frame() {
    if (!buf) return;
    const data = img.data;
    for (let y = 0; y < ch; y++) {
      const py = y / ch;
      for (let x = 0; x < cw; x++) {
        const px = x / cw;
        const a = smooth(0.90, 2.40, field(blobsA, px, py));
        const b = smooth(0.90, 2.40, field(blobsB, px, py));
        const i = (y * cw + x) * 4;
        // on a narrow screen the same tone reads much heavier, so it is held back
        const k = narrow;
        const la = a * 0.55 * k;
        const da = b * 0.20 * k * (1 - la * 0.35);
        data[i] = LIGHT[0] * la + DARK[0] * da;
        data[i + 1] = LIGHT[1] * la + DARK[1] * da;
        data[i + 2] = LIGHT[2] * la + DARK[2] * da;
        data[i + 3] = Math.min(255, (la + da) * 255);
      }
    }
    bctx.putImageData(img, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(buf, 0, 0, cv.width, cv.height);
  }

  /** One frame, then keep going only while the pointer is still pushing. */
  function tick() {
    frame();
    pull.e *= 0.925;
    if (pull.e < 0.004) {
      pull.e = 0;
      raf = 0;
      frame();
      return;
    }
    raf = requestAnimationFrame(tick);
  }

  const wake = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };

  // the portrait owns its own patch: over him, only the liquid on him answers
  let who = null;
  const overWho = (cx, cy) => {
    if (!who) who = document.querySelector("[data-portrait]") || document.querySelector("[data-who]");
    if (!who) return false;
    const b = who.getBoundingClientRect();
    return cx >= b.left && cx <= b.right && cy >= b.top && cy <= b.bottom;
  };

  function place(cx, cy) {
    const r = cv.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if (overWho(cx, cy)) {
      pull.on = false;
      return;
    }
    const u = (cx - r.left) / r.width;
    const v = (cy - r.top) / r.height;
    if (u < -0.1 || u > 1.1 || v < -0.1 || v > 1.1) {
      pull.on = false;
      return;
    }
    // the hand pushes hardest while it is moving; standing still lets it settle
    const d = Math.hypot(u - pull.x, v - pull.y);
    pull.x = u;
    pull.y = v;
    pull.on = true;
    pull.e = Math.min(1, pull.e + 0.22 + d * 2.2);
    wake();
  }

  resize();
  frame();

  if (!calm) {
    addEventListener("pointermove", (e) => place(e.clientX, e.clientY), { passive: true });
    addEventListener("pointerdown", (e) => place(e.clientX, e.clientY), { passive: true });
    addEventListener("touchmove", (e) => {
      const t = e.touches && e.touches[0];
      if (t) place(t.clientX, t.clientY);
    }, { passive: true });
    document.addEventListener("pointerleave", () => {
      pull.on = false;
      wake();
    });
    addEventListener("blur", () => {
      pull.on = false;
      wake();
    });
  }

  addEventListener("resize", () => {
    resize();
    frame();
  });
  }

  // the hero's pale shapes are on the first screen, so they are drawn now; the violet field
  // is a long scroll away and is built once the picture has had the main thread to itself
  document.querySelectorAll("[data-waves]").forEach((c) =>
    init(c, [253, 252, 255], [222, 216, 238]));

  const violet = () => {
    document.querySelectorAll("[data-waves-violet]").forEach((c) =>
      init(c, [86, 58, 168], [26, 13, 56]));
  };
  if (document.querySelector("[data-waves-violet]")) {
    if ("requestIdleCallback" in window) requestIdleCallback(violet, { timeout: 2500 });
    else setTimeout(violet, 1500);
  }
})();
