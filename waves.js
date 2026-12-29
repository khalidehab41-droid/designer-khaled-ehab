/* The organic background: slow liquid blobs behind the hero, the same shapes the
   reference has sitting under the whole page. Two fields, one a shade lighter than
   the page and one a shade darker, both morphing on their own slow clocks.
   Drawn into a small buffer and scaled up, so the edges stay soft and it costs
   almost nothing. Reduced motion gets one still frame. */
(() => {
  "use strict";

  const cv = document.querySelector("[data-waves]");
  if (!cv) return;
  const ctx = cv.getContext("2d", { alpha: true });
  if (!ctx) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const STEP = 5; // one field pixel per five css pixels
  const LIGHT = [253, 252, 255]; // the pale blobs
  const DARK = [222, 216, 238]; // the soft violet ones

  let W = 0;
  let H = 0;
  let cw = 0;
  let ch = 0;
  let buf = null;
  let img = null;
  let t0 = 0;

  const blobsA = [];
  const blobsB = [];
  const rnd = (a, b) => a + Math.random() * (b - a);
  for (let i = 0; i < 11; i++) {
    blobsA.push({
      x: rnd(0.05, 0.95), y: rnd(0.05, 0.95),
      r: rnd(0.075, 0.16),
      ax: rnd(0.03, 0.09), ay: rnd(0.03, 0.09),
      fx: rnd(0.05, 0.13), fy: rnd(0.04, 0.11),
      px: rnd(0, 6.28), py: rnd(0, 6.28),
    });
  }
  for (let i = 0; i < 8; i++) {
    blobsB.push({
      x: rnd(0.05, 0.95), y: rnd(0.05, 0.95),
      r: rnd(0.07, 0.15),
      ax: rnd(0.03, 0.10), ay: rnd(0.03, 0.10),
      fx: rnd(0.04, 0.11), fy: rnd(0.05, 0.12),
      px: rnd(0, 6.28), py: rnd(0, 6.28),
    });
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
    const bctx = buf.getContext("2d");
    img = bctx.createImageData(cw, ch);
  }

  let ar = 1;

  function field(list, time, px, py) {
    let sum = 0;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      const bx = b.x + Math.sin(time * b.fx * 6.283 + b.px) * b.ax;
      const by = b.y + Math.cos(time * b.fy * 6.283 + b.py) * b.ay;
      const br = b.r * (1 + 0.12 * Math.sin(time * 0.31 + b.px));
      const dx = px - bx;
      const dy = (py - by) * ar;
      const d2 = dx * dx + dy * dy;
      sum += (br * br) / (d2 + 0.0004);
    }
    return sum;
  }

  const smooth = (e0, e1, x) => {
    const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return k * k * (3 - 2 * k);
  };

  function frame(now) {
    if (!buf) return;
    const time = (now - t0) / 1000;
    const data = img.data;
    ar = Math.min(2.5, Math.max(0.4, H / Math.max(1, W)));
    for (let y = 0; y < ch; y++) {
      const py = y / ch;
      for (let x = 0; x < cw; x++) {
        const px = x / cw;
        const a = smooth(0.90, 2.40, field(blobsA, time, px, py));
        const b = smooth(0.90, 2.40, field(blobsB, time, px, py));
        const i = (y * cw + x) * 4;
        // pale blobs first, then the grey-violet ones over them
        const la = a * 0.55;
        const da = b * 0.20 * (1 - la * 0.35);
        data[i] = LIGHT[0] * la + DARK[0] * da;
        data[i + 1] = LIGHT[1] * la + DARK[1] * da;
        data[i + 2] = LIGHT[2] * la + DARK[2] * da;
        data[i + 3] = Math.min(255, (la + da) * 255);
      }
    }
    buf.getContext("2d").putImageData(img, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(buf, 0, 0, cv.width, cv.height);
  }

  function loop(now) {
    frame(now);
    requestAnimationFrame(loop);
  }

  resize();
  t0 = performance.now();
  if (calm) {
    frame(t0 + 4000);
  } else {
    requestAnimationFrame(loop);
  }
  addEventListener("resize", () => {
    resize();
    if (calm) frame(t0 + 4000);
  });
})();
