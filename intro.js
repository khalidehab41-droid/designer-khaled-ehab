/* The opening, timed off the reference recording (30 fps):
   0.00-2.55  night-side Earth: the limb across the top, city lights below
   2.55-3.05  the planet goes dark
   3.05-3.40  a wireframe floor fades up out of the dark
   3.50-4.35  K assembles out of metal blocks, column by column
   4.30-5.15  E assembles the same way, overlapping the end of K
   5.15-6.10  the mark stands; the violet glow breathes under it
   6.10-6.50  the dark screen lifts into the light page
   Plays once per session; skip with any input, the button, or ?intro=0.
   ?intro=1&hold=4.2 draws one frame at that second (used for screenshots). */
(() => {
  "use strict";

  const T_EARTH_OUT = 2.55; // the planet starts to go
  const T_BLACK = 3.05; // fully black
  const T_GRID = 3.05; // the floor starts to fade up
  const T_K = 3.5; // K's first block leaves
  const T_E = 4.3; // E follows
  const T_HOLD = 5.15; // both letters are up
  const T_FLIP = 6.1; // the screen lifts into the page
  const T_END = 6.5;
  const FALL = 0.30; // one block's fall
  const LIFT = 1.55; // how far above its slot a block starts, in cells

  const box = document.querySelector("[data-intro-box]");
  if (!box) return;
  const canvas = box.querySelector("[data-intro-canvas]");
  const skipBtn = box.querySelector("[data-intro-skip]");
  const html = document.documentElement;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let asked = null;
  let hold = null;
  try {
    const q = new URLSearchParams(location.search);
    asked = q.get("intro");
    if (q.get("hold")) hold = parseFloat(q.get("hold"));
  } catch (e) {}
  let seen = false;
  try {
    seen = sessionStorage.getItem("ke-intro") === "1";
  } catch (e) {}

  const gone = () => {
    box.remove();
    delete html.dataset.intro;
  };

  if (calm || asked === "0" || (seen && asked !== "1")) {
    gone();
    return;
  }
  try {
    sessionStorage.setItem("ke-intro", "1");
  } catch (e) {}
  html.dataset.intro = "play";

  const ctx = canvas.getContext("2d");
  if (!ctx) return gone();

  const scene = document.createElement("canvas");
  const sctx = scene.getContext("2d");

  let w = 0;
  let h = 0;
  let dpr = 1;
  let t = 0;
  let last = 0;
  let raf = 0;
  let speed = 1;
  let over = false;

  let earth = null; // the planet
  let blocks = []; // the mark, as blocks on a cell grid
  let strays = []; // loose blocks that fall around it
  let glow = null; // the blurred violet silhouette behind the mark
  let gridCv = null; // the floor
  let cell = 0;
  let markW = 0;
  let markH = 0;
  let markX = 0;
  let markY = 0;

  const earthImg = new Image();
  earthImg.decoding = "async";
  earthImg.src = "earth.jpg?v=24fdac3e";
  earthImg.onload = () => {
    earth = earthImg;
  };

  const ease = (x) => 1 - Math.pow(1 - x, 3);
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

  /* ---------- the mark: KE cut into a cell grid ---------- */

  function buildMark() {
    const size = Math.min(h * 0.46, w * 0.36); // cap height
    const font = `800 ${size}px "Hubot Sans", "Helvetica Neue", Arial, sans-serif`;
    const probe = document.createElement("canvas").getContext("2d");
    probe.font = font;
    const text = "KE";
    const tw = probe.measureText(text).width;
    const pad = size * 0.12;
    const cw = Math.ceil(tw + pad * 2);
    const ch = Math.ceil(size + pad * 2);

    const mask = document.createElement("canvas");
    mask.width = cw;
    mask.height = ch;
    const mg = mask.getContext("2d");
    mg.font = font;
    mg.fillStyle = "#fff";
    mg.textBaseline = "alphabetic";
    mg.fillText(text, pad, pad + size * 0.76);
    const px = mg.getImageData(0, 0, cw, ch).data;

    cell = Math.max(5, Math.round(size / 12)); // twelve blocks tall
    const cols = Math.ceil(cw / cell);
    const rows = Math.ceil(ch / cell);
    const out = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        let hits = 0;
        let n = 0;
        for (let sy = 0; sy < 4; sy++) {
          for (let sx = 0; sx < 4; sx++) {
            const x = Math.min(cw - 1, Math.round(i * cell + (sx + 0.5) * cell / 4));
            const y = Math.min(ch - 1, Math.round(j * cell + (sy + 0.5) * cell / 4));
            n++;
            if (px[(y * cw + x) * 4 + 3] > 128) hits++;
          }
        }
        if (hits / n > 0.45) out.push({ i, j });
      }
    }

    // which letter a block belongs to, so E can wait for K
    const split = cw * 0.5;
    const firstCol = [Infinity, Infinity];
    out.forEach((b) => {
      b.letter = b.i * cell < split ? 0 : 1;
      firstCol[b.letter] = Math.min(firstCol[b.letter], b.i);
    });
    // order: left to right inside each letter, with a little scatter
    out.forEach((b) => {
      b.delay = (b.i - firstCol[b.letter]) * 0.035 + Math.random() * 0.06;
    });
    blocks = out;

    markW = cols * cell;
    markH = rows * cell;
    markX = (w - markW) / 2;
    markY = h * (w < h ? 0.5 : 0.5) - markH * (w < h ? 0.5 : 0.56);

    // loose blocks: they fall first and fade, as if the mark were dropping into place
    strays = [];
    for (let k = 0; k < 16; k++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      strays.push({
        x: side < 0
          ? markX - cell * (1.2 + Math.random() * 2.4)
          : markX + markW + cell * (0.4 + Math.random() * 2.4),
        y: markY + markH * (0.35 + Math.random() * 0.75),
        delay: Math.random() * 0.5,
        spin: (Math.random() - 0.5) * 0.5,
        size: cell * (0.8 + Math.random() * 0.5),
      });
    }

    // the violet halo: the whole silhouette, blurred once
    glow = document.createElement("canvas");
    glow.width = Math.round(markW + cell * 8);
    glow.height = Math.round(markH + cell * 8);
    const gg = glow.getContext("2d");
    gg.filter = `blur(${Math.round(cell * 1.5)}px)`;
    gg.fillStyle = "rgba(122,84,255,.85)";
    blocks.forEach((b) => {
      gg.fillRect(cell * 4 + b.i * cell, cell * 4 + b.j * cell, cell, cell);
    });
  }

  function build() {
    const d = Math.min(2, window.devicePixelRatio || 1);
    w = box.clientWidth;
    h = box.clientHeight;
    dpr = d;
    canvas.width = scene.width = Math.round(w * d);
    canvas.height = scene.height = Math.round(h * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    sctx.setTransform(d, 0, 0, d, 0, 0);
    buildGrid();
    buildMark();
  }

  /* ---------- the planet ---------- */

  function drawEarth(time) {
    if (!earth) {
      sctx.fillStyle = "#000";
      sctx.fillRect(0, 0, w, h);
      return;
    }
    const a = clamp01(time / 0.55) * (1 - clamp01((time - T_EARTH_OUT) / (T_BLACK - T_EARTH_OUT)));
    if (a <= 0) {
      sctx.fillStyle = "#000";
      sctx.fillRect(0, 0, w, h);
      return;
    }
    const push = 1.055 - 0.045 * clamp01(time / T_BLACK); // a slow drift in
    const scale = Math.max(w / earth.width, h / earth.height) * push;
    const dw = earth.width * scale;
    const dh = earth.height * scale;
    const dx = (w - dw) / 2;
    const dy = (h - dh) / 2 - dh * 0.012 * (1 - clamp01(time / T_BLACK));
    sctx.fillStyle = "#000";
    sctx.fillRect(0, 0, w, h);
    sctx.globalAlpha = a;
    sctx.drawImage(earth, dx, dy, dw, dh);
    sctx.globalAlpha = 1;
  }

  /* ---------- the floor ---------- */

  function buildGrid() {
    // the floor, drawn once: it is a plane running away from the camera, no horizon in frame
    gridCv = document.createElement("canvas");
    gridCv.width = Math.round(w * dpr);
    gridCv.height = Math.round(h * dpr);
    const g = gridCv.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#151223";
    g.fillRect(0, 0, w, h);
    const vx = w / 2;
    const vy = -h * 0.14;
    const f = h - vy;
    g.lineWidth = 1;
    for (let k = -44; k <= 44; k++) {
      g.strokeStyle = `rgba(168,170,198,${0.26 - 0.0038 * Math.abs(k)})`;
      g.beginPath();
      g.moveTo(vx + k * w * 0.006, vy);
      g.lineTo(vx + k * w * 0.052, h);
      g.stroke();
    }
    for (let z = 1; z <= 64; z++) {
      const y = vy + f / z;
      if (y > h + 1) continue;
      g.strokeStyle = `rgba(168,170,198,${0.16 + 0.28 * Math.min(1, z / 10)})`;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
    // a violet pool of light sitting under where the mark will stand
    const vg = g.createRadialGradient(w / 2, h * 0.55, 0, w / 2, h * 0.55, Math.max(w, h) * 0.55);
    vg.addColorStop(0, "rgba(96,66,205,.34)");
    vg.addColorStop(0.5, "rgba(52,34,120,.16)");
    vg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = vg;
    g.fillRect(0, 0, w, h);
    // and the plane thins out into the dark towards the top of the frame
    const fade = g.createLinearGradient(0, 0, 0, h * 0.30);
    fade.addColorStop(0, "rgba(10,8,18,1)");
    fade.addColorStop(0.5, "rgba(10,8,18,.55)");
    fade.addColorStop(1, "rgba(10,8,18,0)");
    g.globalCompositeOperation = "destination-out";
    g.fillStyle = fade;
    g.fillRect(0, 0, w, h * 0.30);
    g.globalCompositeOperation = "source-over";
    // the corners stay dark
    const vig = g.createRadialGradient(w / 2, h * 0.55, Math.min(w, h) * 0.2, w / 2, h * 0.55, Math.max(w, h) * 0.85);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,.45)");
    g.fillStyle = vig;
    g.fillRect(0, 0, w, h);
  }

  function drawGrid(alpha) {
    if (alpha <= 0 || !gridCv) return;
    sctx.save();
    sctx.globalAlpha = alpha;
    sctx.drawImage(gridCv, 0, 0, w, h);
    sctx.restore();
  }

  /* ---------- the blocks ---------- */

  function drawBlock(x, y, s, alpha, tilt) {
    if (alpha <= 0) return;
    sctx.save();
    sctx.globalAlpha = alpha;
    // the violet shadow, down and to the right
    sctx.fillStyle = "rgba(74,50,186,.85)";
    sctx.fillRect(x + s * 0.15, y + s * 0.19, s * 0.98, s * 0.98);
    // the metal face
    const g = sctx.createLinearGradient(x, y, x + s * 0.4, y + s);
    g.addColorStop(0, "#f4f5f8");
    g.addColorStop(0.42, "#d5d7e1");
    g.addColorStop(1, "#a9acbd");
    sctx.fillStyle = g;
    sctx.fillRect(x, y, s * 0.98, s * 0.98);
    // a lit top edge and a violet edge along the bottom
    sctx.fillStyle = "rgba(255,255,255,.85)";
    sctx.fillRect(x, y, s * 0.98, Math.max(1, s * 0.09));
    sctx.fillStyle = "rgba(120,86,255,.5)";
    sctx.fillRect(x, y + s * 0.88, s * 0.98, Math.max(1, s * 0.09));
    // the grout that makes it read as one block of many
    sctx.strokeStyle = "rgba(28,24,44,.28)";
    sctx.lineWidth = Math.max(1, s * 0.05);
    sctx.strokeRect(x + s * 0.02, y + s * 0.02, s * 0.94, s * 0.94);
    sctx.restore();
  }

  function drawMark(time) {
    // how far the whole thing has come together
    const prog = clamp01((time - T_K) / (T_HOLD - T_K));
    if (prog <= 0) return;

    // the halo behind
    if (glow) {
      const breathe = 0.55 + 0.45 * Math.sin(time * 2.2);
      sctx.save();
      sctx.globalAlpha = 0.30 * prog * (0.75 + 0.25 * breathe);
      sctx.drawImage(glow, markX - cell * 4, markY - cell * 4 + cell * 0.3, glow.width, glow.height);
      sctx.restore();
    }

    // the loose blocks first
    for (const st of strays) {
      const p = clamp01((time - (T_K - 0.5) - st.delay * 0.6) / (FALL * 0.9));
      if (p <= 0) continue;
      const y = st.y - (1 - ease(p)) * cell * LIFT * 1.6;
      const a = 0.85 * (1 - clamp01((p - 0.75) / 0.25));
      drawBlock(st.x, y, st.size, a, 0);
    }

    // then the letters, block by block
    for (const b of blocks) {
      const start = (b.letter === 0 ? T_K : T_E) + b.delay;
      const p = clamp01((time - start) / FALL);
      if (p <= 0) continue;
      const drop = (1 - ease(p)) * cell * LIFT;
      const x = markX + b.i * cell;
      const y = markY + b.j * cell - drop;
      const a = 0.35 + 0.65 * clamp01(p * 2.2);
      drawBlock(x, y, cell, a, 0);
    }
  }

  /* ---------- the frame ---------- */

  function compose(time) {
    sctx.clearRect(0, 0, w, h);
    const push = 1 + 0.03 * clamp01(time / T_FLIP);
    sctx.save();
    sctx.translate(w / 2, h / 2);
    sctx.scale(push, push);
    sctx.translate(-w / 2, -h / 2);

    if (time < T_BLACK) {
      drawEarth(time);
    } else {
      sctx.fillStyle = "#0a0812";
      sctx.fillRect(0, 0, w, h);
      drawGrid(clamp01((time - T_GRID) / 0.28));
      drawMark(time);
    }
    sctx.restore();
  }

  function draw() {
    if (!blocks.length) return;
    if (t >= T_FLIP) box.dataset.open = "true";
    ctx.clearRect(0, 0, w, h);
    if (t < T_FLIP) {
      compose(t);
      ctx.drawImage(scene, 0, 0, w, h);
      return;
    }
    // the screen lifts into the page: it fades off the light hero behind it
    const k = ease(clamp01((t - T_FLIP) / (T_END - T_FLIP)));
    compose(T_FLIP);
    ctx.globalAlpha = 1 - k;
    const s = 1 + 0.05 * k;
    ctx.translate(w / 2, h / 2);
    ctx.scale(s, s);
    ctx.translate(-w / 2, -h / 2);
    ctx.drawImage(scene, 0, 0, w, h);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    // one soft bloom at the moment of the flip, so it is a lift and not a cut
    const veil = Math.sin(Math.PI * k) * 0.22;
    if (veil > 0.002) {
      ctx.fillStyle = `rgba(247,245,252,${veil})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  const finish = () => {
    if (over) return;
    over = true;
    cancelAnimationFrame(raf);
    events.forEach((n) => removeEventListener(n, skip, { passive: true }));
    box.dataset.open = "true";
    setTimeout(gone, 240);
  };

  // Skipping puts him at the top of the page. The gesture that skipped is also the
  // gesture that would otherwise carry on scrolling, so it is held for half a second
  // and the page is put back at the start.
  let holdUntil = 0;
  const guard = (e) => {
    if (performance.now() > holdUntil) return;
    if (e.cancelable) e.preventDefault();
    scrollTo(0, 0);
  };
  const lockScroll = () => {
    holdUntil = performance.now() + 550;
    scrollTo(0, 0);
  };

  const skip = (e) => {
    if (over) return;
    lockScroll();
    if (e && e.cancelable) e.preventDefault();
    if (t >= T_FLIP) return finish();
    t = T_FLIP;
    speed = 2.4;
  };

  const tick = (now) => {
    if (over) return;
    raf = requestAnimationFrame(tick);
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    t += dt * speed;
    if (t >= T_END) return finish();
    if (t >= T_FLIP) box.dataset.open = "true";
    draw();
  };

  const events = ["wheel", "touchmove", "keydown", "click", "pointerdown"];

  const start = () => {
    if (over) return;
    build();
    if (asked === "1" && hold !== null) {
      t = hold;
      draw();
      return;
    }
    events.forEach((n) => addEventListener(n, skip, { passive: true }));
    skipBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      lockScroll();
      skip();
    });
    addEventListener("wheel", guard, { passive: false });
    addEventListener("touchmove", guard, { passive: false });
    raf = requestAnimationFrame(tick);
  };

  // the clock starts on load; the mark is rebuilt once the type is in, which is
  // long before it is needed at 3.50 s
  start();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (!over && t < T_GRID) build();
    }).catch(() => {});
  }
  addEventListener("resize", () => {
    if (!over) build();
  });
})();
