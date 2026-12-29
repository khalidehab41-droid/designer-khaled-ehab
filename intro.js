/* The opening: a wall of small steel blocks with the KE mark standing out of it,
   then the wall drops away and the page is behind it. Plays once per session. */
(() => {
  "use strict";

  const END = 5.2; // seconds, whole opening
  const OPEN = 2.9; // the wall starts to fall away here
  const RISE = 0.55; // first block column starts to stand up
  const STEP = 0.7; // time the standing up takes, left to right

  const box = document.querySelector("[data-intro-box]");
  if (!box) return;
  const canvas = box.querySelector("[data-intro-canvas]");
  const skipBtn = box.querySelector("[data-intro-skip]");
  const html = document.documentElement;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let asked = null;
  try {
    asked = new URLSearchParams(location.search).get("intro");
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

  let w = 0;
  let h = 0;
  let dpr = 1;
  let wall = null; // the block wall, drawn once
  let mark = null; // the letters standing out of it
  let t = 0;
  let last = 0;
  let raf = 0;
  let speed = 1;
  let over = false;

  const scene = document.createElement("canvas");
  const sctx = scene.getContext("2d");

  /* ---------- the pieces, drawn once ---------- */

  function tiles(size, light) {
    // one repeating patch of blocks: a light top with a darker rim and a grout line
    const cell = size;
    const c = document.createElement("canvas");
    c.width = c.height = cell * 6;
    const g = c.getContext("2d");
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.fillStyle = light ? "#3b3654" : "#151122";
    g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 6; j++) {
        const v = rnd();
        const x = i * cell;
        const y = j * cell;
        if (light) {
          const l = 74 + v * 14;
          g.fillStyle = `hsl(252 8% ${l}%)`;
        } else {
          const l = 15 + v * 8;
          g.fillStyle = `hsl(252 22% ${l}%)`;
        }
        g.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        // the lit top edge of each block
        g.fillStyle = light ? "rgba(255,255,255,.28)" : "rgba(255,255,255,.05)";
        g.fillRect(x + 1, y + 1, cell - 2, Math.max(1, cell * 0.1));
      }
    return c;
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

    const cell = Math.max(14, Math.round(Math.min(w, h * 1.6) / 58));
    const patch = tiles(cell, false);
    const light = tiles(cell, true);

    // the wall
    wall = document.createElement("canvas");
    wall.width = canvas.width;
    wall.height = canvas.height;
    const wg = wall.getContext("2d");
    wg.setTransform(d, 0, 0, d, 0, 0);
    wg.fillStyle = wg.createPattern(patch, "repeat");
    wg.fillRect(0, 0, w, h);
    // a soft light behind where the letters stand, and dark corners
    const glow = wg.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.62);
    glow.addColorStop(0, "rgba(120,104,190,.30)");
    glow.addColorStop(0.45, "rgba(40,32,80,.12)");
    glow.addColorStop(1, "rgba(0,0,0,.72)");
    wg.fillStyle = glow;
    wg.fillRect(0, 0, w, h);

    // the letters
    mark = document.createElement("canvas");
    mark.width = canvas.width;
    mark.height = canvas.height;
    const mg = mark.getContext("2d");
    mg.setTransform(d, 0, 0, d, 0, 0);
    const size = Math.min(w * 0.42, h * 0.62);
    mg.font = `800 ${size}px "Hubot Sans", "Helvetica Neue", Arial, sans-serif`;
    mg.textAlign = "center";
    mg.textBaseline = "middle";
    const text = "KE";
    const cx = w * 0.5;
    const cy = h * 0.5;

    // the block sides, stepping back down and to the right
    const step = Math.max(1.5, size * 0.013);
    for (let i = 9; i >= 1; i--) {
      mg.fillStyle = i > 5 ? "#171226" : "#2b1f63";
      mg.fillText(text, cx + i * step * 0.5, cy + i * step);
    }
    // the lit face, made of blocks
    mg.save();
    mg.shadowColor = "rgba(116,86,255,.5)";
    mg.shadowBlur = size * 0.16;
    mg.fillStyle = mg.createPattern(light, "repeat");
    mg.fillText(text, cx, cy);
    mg.restore();
    // and a violet line where the face meets the side
    mg.strokeStyle = "rgba(126,96,255,.55)";
    mg.lineWidth = Math.max(1, size * 0.007);
    mg.strokeText(text, cx + step * 0.3, cy + step * 0.5);

    draw();
  }

  /* ---------- the opening, frame by frame ---------- */

  const ease = (x) => 1 - Math.pow(1 - x, 3);

  function compose(time) {
    sctx.clearRect(0, 0, w, h);
    const push = 1 + 0.045 * Math.min(1, time / OPEN); // the slow push in
    sctx.save();
    sctx.translate(w / 2, h / 2);
    sctx.scale(push, push);
    sctx.translate(-w / 2, -h / 2);

    sctx.globalAlpha = Math.min(1, time / 0.45);
    if (wall) sctx.drawImage(wall, 0, 0, w, h);
    sctx.globalAlpha = 1;

    // the columns of the mark stand up, left to right
    if (mark && time > RISE) {
      const cell = Math.max(14, Math.round(Math.min(w, h * 1.6) / 58));
      const cols = Math.ceil(w / cell);
      for (let i = 0; i < cols; i++) {
        const p = ease(Math.min(1, Math.max(0, (time - RISE - (i / cols) * STEP) / 0.42)));
        if (p <= 0) continue;
        const x = i * cell;
        const sw = Math.min(cell, w - x);
        const rise = (1 - p) * h * 0.55;
        sctx.drawImage(mark, x * dpr, 0, sw * dpr, h * dpr, x, rise, sw, h);
      }
    }
    sctx.restore();
  }

  function draw() {
    if (!wall) return;
    ctx.clearRect(0, 0, w, h);
    if (t >= OPEN) box.dataset.open = "true";
    if (t < OPEN) {
      compose(t);
      ctx.drawImage(scene, 0, 0, w, h);
      return;
    }
    // the wall comes apart from the middle and the page is behind it
    const k = Math.min(1, (t - OPEN) / (END - OPEN));
    const out = ease(k);
    compose(Math.min(t, OPEN));
    const half = w / 2;
    ctx.save();
    // left half
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, half, h);
    ctx.clip();
    ctx.translate(half / 2 - out * w * 0.42, h / 2 + out * h * 0.5);
    ctx.rotate(-out * 0.13);
    ctx.translate(-half / 2, -h / 2);
    ctx.drawImage(scene, 0, 0, w, h);
    ctx.restore();
    // right half
    ctx.save();
    ctx.beginPath();
    ctx.rect(half, 0, half, h);
    ctx.clip();
    ctx.translate(half / 2 + out * w * 0.42, h / 2 + out * h * 0.5);
    ctx.rotate(out * 0.13);
    ctx.translate(-half / 2, -h / 2);
    ctx.drawImage(scene, 0, 0, w, h);
    ctx.restore();
    ctx.restore();
  }

  const finish = () => {
    if (over) return;
    over = true;
    cancelAnimationFrame(raf);
    events.forEach((n) => removeEventListener(n, skip, { passive: true }));
    box.dataset.open = "true";
    setTimeout(gone, 260);
  };

  const skip = () => {
    if (over) return;
    if (t >= OPEN) return finish();
    t = OPEN;
    speed = 2.2;
  };

  const tick = (now) => {
    if (over) return;
    raf = requestAnimationFrame(tick);
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    t += dt * speed;
    if (t >= END) return finish();
    if (t >= OPEN) box.dataset.open = "true";
    draw();
  };

  const events = ["wheel", "touchmove", "keydown", "click", "pointerdown"];

  const start = () => {
    if (over) return;
    build();
    if (asked === "1" && /hold=([\d.]+)/.test(location.search)) {
      t = parseFloat(location.search.match(/hold=([\d.]+)/)[1]);
      draw();
      return;
    }
    events.forEach((n) => addEventListener(n, skip, { passive: true }));
    skipBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      skip();
    });
    raf = requestAnimationFrame(tick);
  };

  const ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  ready.then(start).catch(start);
  addEventListener("resize", () => {
    if (!over) build();
  });
})();
