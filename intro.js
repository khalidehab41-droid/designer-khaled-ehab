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

  /* The same beats as the recording, with the dead time cut out of them: he wants the
     picture live the moment he arrives, so the reveal is 2.9 s rather than 6.5 s and a
     touch leaves it at once. */
  const T_EARTH_OUT = 1.00; // the planet starts to go
  const T_BLACK = 1.20; // fully black
  const T_GRID = 1.20; // the floor starts to fade up
  const T_K = 1.40; // K's first block leaves
  const T_E = 1.72; // E follows
  const T_HOLD = 2.10; // both letters are up
  const T_FLIP = 2.50; // the screen lifts into the page
  const T_END = 2.90;
  const FALL = 0.22; // one block's fall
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

  let lifted = false;
  /** The curtain is on its way up: from here the picture behind it is live. */
  const lift = () => {
    if (lifted) return;
    lifted = true;
    try { dispatchEvent(new CustomEvent("ke:intro-lift")); } catch (e) {}
  };

  const gone = () => {
    box.remove();
    delete html.dataset.intro;
    lift();
    try { dispatchEvent(new CustomEvent("ke:intro-done")); } catch (e) {}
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

  let boot = null; // starts the opening once the planet is in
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

  // a phone gets a 1600 px planet instead of the 2120 px one: it is drawn at most 1.9x up
  // there, and the smaller file is on screen a second sooner on a phone connection
  const earthSrc = innerWidth < 701 ? "earth-1600.jpg?v=9452fa3e" : "earth.jpg?v=5990aff1";
  const earthImg = new Image();
  earthImg.decoding = "async";
  earthImg.src = earthSrc;
  earthImg.onload = () => {
    earth = earthImg;
    if (boot) boot();
  };
  earthImg.onerror = () => { if (boot) boot(); };

  const ease = (x) => 1 - Math.pow(1 - x, 3);
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

  /* ---------- the mark: KE cut into a cell grid ---------- */

  function buildMark() {
    const size = Math.min(h * 0.46, w * 0.36); // cap height
    const text = "KE";

    /* A canvas that asks for the display face while it is still on its way draws nothing,
       and then there is no mark to show. So the mark is cut twice at worst: once in the
       display face, and if that comes back empty, once in a face that is already here. */
    const cut = (font) => {
      const probe = document.createElement("canvas").getContext("2d");
      probe.font = font;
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
      const cl = Math.max(5, Math.round(size / 12)); // twelve blocks tall
      const cols = Math.ceil(cw / cl);
      const rows = Math.ceil(ch / cl);
      const out = [];
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          let hits = 0;
          let n = 0;
          for (let sy = 0; sy < 4; sy++) {
            for (let sx = 0; sx < 4; sx++) {
              const x = Math.min(cw - 1, Math.round(i * cl + (sx + 0.5) * cl / 4));
              const y = Math.min(ch - 1, Math.round(j * cl + (sy + 0.5) * cl / 4));
              n++;
              if (px[(y * cw + x) * 4 + 3] > 128) hits++;
            }
          }
          if (hits / n > 0.45) out.push({ i, j });
        }
      }
      return { out, cell: cl, cols, rows, cw };
    };

    let cut1 = cut(`800 ${size}px "Hubot Sans", "Helvetica Neue", Arial, sans-serif`);
    if (!cut1.out.length) cut1 = cut(`800 ${size}px Arial, "Helvetica Neue", sans-serif`);
    cell = cut1.cell;
    const cols = cut1.cols;
    const rows = cut1.rows;
    const out = cut1.out;
    const cw = cut1.cw;

    // which letter a block belongs to, so E can wait for K
    const split = cw * 0.5;
    const firstCol = [Infinity, Infinity];
    out.forEach((b) => {
      b.letter = b.i * cell < split ? 0 : 1;
      firstCol[b.letter] = Math.min(firstCol[b.letter], b.i);
    });
    // order: left to right inside each letter, with a little scatter
    out.forEach((b) => {
      b.delay = (b.i - firstCol[b.letter]) * 0.022 + Math.random() * 0.04;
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

    /* The violet halo: the whole silhouette, blurred once. A blur this wide on a
       full-size canvas took seconds in software, so the halo is built at a sixth of
       the size with a sixth of the blur and scaled back up. It is a soft glow; the
       upscale cannot be seen, and the seconds it cost are gone. */
    const SC = 6;
    glow = document.createElement("canvas");
    glow.width = Math.ceil((markW + cell * 8) / SC);
    glow.height = Math.ceil((markH + cell * 8) / SC);
    const gg = glow.getContext("2d");
    gg.filter = `blur(${Math.max(1, (cell * 1.5) / SC)}px)`;
    gg.fillStyle = "rgba(122,84,255,.85)";
    blocks.forEach((b) => {
      gg.fillRect((cell * 4 + b.i * cell) / SC, (cell * 4 + b.j * cell) / SC, cell / SC, cell / SC);
    });
  }

  function build() {
    w = box.clientWidth;
    h = box.clientHeight;
    /* The opening repaints the whole screen every frame. At 2x on a laptop that buffer is
       five million pixels a frame and it starves the page behind it, so the buffer is held
       to a pixel budget: sharp where it matters, never a reason for the site to wait. */
    const raw = Math.min(2, window.devicePixelRatio || 1);
    const budget = 2600000;
    const d = Math.min(raw, Math.max(1, Math.sqrt(budget / Math.max(1, w * h))));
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
    const a = clamp01(time / 0.34) * (1 - clamp01((time - T_EARTH_OUT) / (T_BLACK - T_EARTH_OUT)));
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

  let gridW = 0;
  let gridH = 0;
  function buildGrid() {
    // the floor, drawn once: it is a plane running away from the camera, no horizon in frame
    if (gridCv && gridW === Math.round(w * dpr) && gridH === Math.round(h * dpr)) return;
    gridW = Math.round(w * dpr);
    gridH = Math.round(h * dpr);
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

  /* One block, painted once. Drawing a few hundred of them a frame with a fresh gradient
     each was the most expensive thing on the page, and it was making the photograph behind
     the opening wait. A block is the same block at every size, so it is baked at 64 px and
     stamped: one drawImage instead of five fills and a gradient. */
  const BLOCK_PX = 64;
  let blockSprite = null;
  function makeBlockSprite() {
    const s = BLOCK_PX;
    const c = document.createElement("canvas");
    c.width = c.height = Math.ceil(s * 1.25);
    const g = c.getContext("2d");
    // the violet shadow, down and to the right
    g.fillStyle = "rgba(74,50,186,.85)";
    g.fillRect(s * 0.15, s * 0.19, s * 0.98, s * 0.98);
    // the metal face
    const lg = g.createLinearGradient(0, 0, s * 0.4, s);
    lg.addColorStop(0, "#f4f5f8");
    lg.addColorStop(0.42, "#d5d7e1");
    lg.addColorStop(1, "#a9acbd");
    g.fillStyle = lg;
    g.fillRect(0, 0, s * 0.98, s * 0.98);
    // a lit top edge and a violet edge along the bottom
    g.fillStyle = "rgba(255,255,255,.85)";
    g.fillRect(0, 0, s * 0.98, Math.max(1, s * 0.09));
    g.fillStyle = "rgba(120,86,255,.5)";
    g.fillRect(0, s * 0.88, s * 0.98, Math.max(1, s * 0.09));
    // the grout that makes it read as one block of many
    g.strokeStyle = "rgba(28,24,44,.28)";
    g.lineWidth = Math.max(1, s * 0.05);
    g.strokeRect(s * 0.02, s * 0.02, s * 0.94, s * 0.94);
    blockSprite = c;
  }

  function drawBlock(x, y, s, alpha) {
    if (alpha <= 0) return;
    if (!blockSprite) makeBlockSprite();
    sctx.globalAlpha = alpha;
    const box = s * 1.25;
    sctx.drawImage(blockSprite, x, y, box, box);
    sctx.globalAlpha = 1;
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
      sctx.drawImage(glow, markX - cell * 4, markY - cell * 4 + cell * 0.3, glow.width * 6, glow.height * 6);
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
      drawGrid(clamp01((time - T_GRID) / 0.20));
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

  const finish = (now) => {
    if (over) return;
    over = true;
    cancelAnimationFrame(raf);
    lift();
    events.forEach((n) => removeEventListener(n, skip, { passive: true }));
    box.dataset.open = "true";
    if (now) gone();                 // a touch does not wait for a fade
    else setTimeout(gone, 140);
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
    finish(true);      // straight to the picture: no catch-up, no fade, no wait
  };

  const tick = (now) => {
    if (over) return;
    raf = requestAnimationFrame(tick);
    // a frame that runs long must not stretch the opening: the recording's timing is wall-clock
    const dt = last ? Math.min((now - last) / 1000, 0.5) : 0;
    last = now;
    t += dt * speed;
    if (t >= T_END) return finish();
    if (t >= T_FLIP) {
      box.dataset.open = "true";
      lift();
    }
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
  boot = () => {
    if (over) return;
    start();
    boot = null;
  };
  if (earth) boot();
  else setTimeout(() => { if (boot) boot(); }, 1200);
  if (document.fonts && document.fonts.ready) {
    // the mark is cut out of the display face: rebuild it the moment that face is in
    if (document.fonts && document.fonts.load) {
      document.fonts.load('800 100px "Hubot Sans"').then(() => {
        if (over) return;
        build();
        if (hold !== null) draw();
      }).catch(() => {});
    }
    document.fonts.ready.then(() => {
      if (!over && t < T_GRID) {
        build();
        if (hold !== null) draw();   // a still frame is drawn once: rebuilding it clears it
      }
    }).catch(() => {});
  }
  addEventListener("resize", () => {
    if (!over) build();
  });
})();
