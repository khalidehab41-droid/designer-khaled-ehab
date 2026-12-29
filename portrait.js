/* The liquid-metal ball over the portrait.

   A chrome ball rises through the photograph. Inside its disc the picture reads as polished
   chrome, a liquid mirror bending his room around itself; outside the disc the photograph is
   untouched. Without WebGL, and with reduced motion, the plain photograph stays. */
(() => {
  "use strict";

  const box = document.querySelector("[data-who]");
  if (!box) return;
  const canvas = box.querySelector("[data-portrait]");
  const photo = box.querySelector(".photo");
  if (!canvas || !photo) return;

  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const html = document.documentElement;

  const VERT = `
  out vec2 uv;
  void main(){ uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2. - 1., 0., 1.); }`;

  const FRAG = `
  precision highp float;
  in vec2 uv;
  out vec4 o;
  uniform sampler2D ph;    // the cutout portrait
  uniform sampler2D sh;    // the same picture, softened: a height field for the metal
  uniform float t;         // 0..1 through the plume, negative when idle
  uniform vec2 orb;        // the plume's centre line, in uv
  uniform float plume;     // plume strength 0..1
  uniform float seed;      // slow drift, so the smoke never repeats

  const float AR = 3.0 / 4.0;
  const vec3 W = vec3(0.299, 0.587, 0.114);

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { return noise(p * 4.) * 0.60 + noise(p * 9.) * 0.28 + noise(p * 21.) * 0.12; }

  /** What the chrome is reflecting: his room, and the violet light he sits in. */
  vec3 env(vec3 r) {
    float y = r.y;
    vec3 c = vec3(0.045, 0.045, 0.090);
    c += vec3(0.86, 0.91, 1.00) * exp(-abs(y - 0.45) * 20.) * 0.95;   // a ceiling strip
    c += vec3(0.28, 0.52, 1.00) * exp(-abs(y - 0.14) * 15.) * 0.85;   // the monitors
    c += vec3(0.62, 0.30, 1.00) * exp(-abs(y + 0.08) * 12.) * 1.05;   // the violet desk edge
    c += vec3(0.92, 0.96, 1.00) * exp(-abs(y + 0.52) * 18.) * 0.45;   // floor bounce
    float s = smoothstep(0.30, 0.78, abs(r.x));
    c += vec3(0.88, 0.92, 1.00) * s * smoothstep(-0.10, 0.60, y) * 1.15;
    c += vec3(1.0) * pow(max(y, 0.), 70.) * 1.10;
    return c;
  }

  /** Polished chrome with a mechanical surface: the photograph bent into metal. */
  vec3 metal(vec2 p, float L) {
    float s1 = texture(sh, p + vec2(0.014, 0.)).r - texture(sh, p - vec2(0.014, 0.)).r;
    float s2 = texture(sh, p + vec2(0., 0.014)).r - texture(sh, p - vec2(0., 0.014)).r;
    vec3 N = normalize(vec3(-s1 * 4.2, -s2 * 4.2, 1.0));
    vec2 liq = vec2(fbm(p * 7.0 + seed), fbm(p * 7.0 + 4.3)) - 0.5;
    N = normalize(N + vec3(liq * 0.42, 0.));
    vec3 R = reflect(vec3(0., 0., -1.), N);
    vec3 c = env(R) * (0.72 + 1.05 * L);
    c += vec3(0.78, 0.84, 1.0) * pow(1.0 - N.z, 3.5) * 0.30;          // grazing sheen
    c += vec3(1.0) * pow(max(dot(R, normalize(vec3(-0.4, 0.5, 0.76))), 0.), 40.) * 1.15;  // a hard specular
    // panel seams, so it reads as built metal rather than a smooth ball
    float band = fract(p.y * 22.0 + fbm(p * 8.0) * 1.4);
    float seam = smoothstep(0.055, 0.0, min(band, 1.0 - band));
    c *= 1.0 - 0.42 * seam;
    float plate = smoothstep(0.42, 0.5, fract(p.x * 9.0 + fbm(p * 5.0) * 2.0));
    c *= 0.92 + 0.16 * plate;
    return c;
  }

  void main() {
    vec4 base = texture(ph, uv);
    float a = base.a;
    if (a < 0.004) { o = vec4(0.); return; }
    vec3 col = base.rgb;

    if (plume > 0.001) {
      // the plume: a smoky horizontal band with a noisy edge, travelling over him
      float n = fbm(uv * vec2(4.6, 2.6) + vec2(seed * 0.7, -seed));
      float n2 = fbm(uv * vec2(9.0, 5.0) - vec2(seed, seed * 0.5));
      float line = orb.y + (n - 0.5) * 0.22;
      float d = uv.y - line;
      float w = 0.058 + 0.030 * n2;

      // everything the plume has swept over turns to metal, then goes back
      float cov = smoothstep(w * 2.3, w * 0.30, abs(d)) * plume;
      float L = texture(sh, uv).r;
      vec3 ch = metal(uv, L);
      col = mix(col, ch, cov);

      // the violet edge that travels with it
      float rim = smoothstep(w * 0.8, 0.0, abs(abs(d) - w * 1.45)) * plume;
      col += vec3(0.50, 0.22, 1.0) * rim * 0.55;
      col += vec3(0.90, 0.84, 1.0) * pow(rim, 3.0) * 0.35;
      // a little smoke in the air around the edge
      col += vec3(0.40, 0.18, 0.85) * smoothstep(0.50, 0.0, abs(d) - w * 2.0) * plume * 0.14;
    }

    o = vec4(col * a, a);
  }`;

  let gl = null;
  let prog = null;
  let tex = null;
  let shadeTex = null;
  let shadeImg = new Image();
  const u = {};
  let started = false;
  let visible = true;
  let raf = 0;
  let t = -1;
  let orb = [0.48, 1.2];
  let plume = 0;
  let seed = 0;
  let armed = false;      // the portrait answers the pointer
  let sweeping = false;   // the opening sweep is running
  let swept = false;      // it has run once
  let hover = false;
  let target = [0.512, 0.6];

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, "#version 300 es\n" + src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader");
    return s;
  };

  const makeTex = (unit) => {
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  };

  const setup = () => {
    gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, preserveDrawingBuffer: true });
    if (!gl) return false;
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "link");
    prog = p;
    gl.useProgram(p);
    for (const name of ["ph", "sh", "t", "orb", "plume", "seed"]) u[name] = gl.getUniformLocation(p, name);
    gl.uniform1i(u.ph, 0);
    gl.uniform1i(u.sh, 1);
    tex = makeTex(0);
    shadeTex = makeTex(1);
    return true;
  };

  /** The photograph as a texture. The metal pass never needs more than about 1000 px, and a
      smaller copy crosses to the GPU in a fraction of the time on a phone. */
  const texSource = () => {
    const nat = photo.naturalWidth || photo.width;
    const cap = innerWidth < 700 ? 800 : 1024;
    if (!nat || nat <= cap) return photo;
    const s = cap / nat;
    const c = document.createElement("canvas");
    c.width = Math.round(nat * s);
    c.height = Math.round((photo.naturalHeight || nat) * s);
    const g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(photo, 0, 0, c.width, c.height);
    return c;
  };

  const upload = () => {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texSource());
    if (shadeImg.complete && shadeImg.naturalWidth) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, shadeTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shadeImg);
    }
  };

  const loadShade = () => {
    shadeImg.src = "hero-shade.jpg?v=95b4e835";
    shadeImg.addEventListener("load", () => { if (gl) { upload(); if (!raf) draw(); } }, { once: true });
  };

  const resize = () => {
    if (!gl) return;
    const r = box.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  };

  const draw = () => {
    if (!gl || !prog) return;
    resize();
    gl.useProgram(prog);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(u.t, t);
    gl.uniform2f(u.orb, orb[0], orb[1]);
    gl.uniform1f(u.plume, plume);
    gl.uniform1f(u.seed, seed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  /* ---------- the plume follows the pointer ---------- */

  /** At rest the photograph itself is shown: no canvas over him, nothing that looks painted on. */
  const rest = () => {
    canvas.classList.remove("on");
    photo.classList.remove("behind");
  };
  const wake = () => {
    canvas.classList.add("on");
    photo.classList.add("behind");
  };

  /** The plume sits under the pointer after the opening, and fades when it leaves him. */
  const follow = () => {
    if (raf || calm.matches || !gl || !armed) return;
    const step = () => {
      const dx = target[0] - orb[0];
      const dy = target[1] - orb[1];
      orb = [orb[0] + dx * 0.16, orb[1] + dy * 0.16];
      seed += 0.004;
      const want = hover ? 1 : 0;
      plume += (want - plume) * 0.10;
      t = 1;
      draw();
      const still = Math.abs(dx) < 0.0015 && Math.abs(dy) < 0.0015;
      if (still && ((hover && Math.abs(plume - 1) < 0.006) || (!hover && plume < 0.006))) {
        if (!hover) { plume = 0; draw(); rest(); }
        raf = 0;
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };

  /** Pointer position in the portrait's own coordinates, so the ball lands under the finger. */
  const track = (cx, cy) => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const u = (cx - r.left) / r.width;
    const v = 1 - (cy - r.top) / r.height;
    const near = u > -0.15 && u < 1.15 && v > -0.15 && v < 1.15;
    if (near) {
      target = [Math.min(1.05, Math.max(-0.05, u)), Math.min(1.05, Math.max(-0.05, v))];
    }
    if (near !== hover) {
      hover = near;
      if (near && armed) wake();
    }
    // a finger on him takes the plume off its sweep: the picture answers at once
    if (near && sweeping) {
      sweeping = false;
      cancelAnimationFrame(raf);
      raf = 0;
      t = 1;
      orb = [target[0], target[1]];
    }
    if (armed && visible) follow();
  };

  /* ---------- the sweep ---------- */

  const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

  /* Timing taken off the recording, frame by frame at 30 fps:
       the metal is fully on him at 6.50 s, gone by 7.60 s (1.10 s of transformation),
       and the violet plume on his face settles back to the photograph by about 11.00 s.
     Our opening runs the same shape in 4.4 s:
       0.00-0.55 s  the plume lifts off his chin and neck (uv.y 0.34), strength 0 to 1
       0.55-2.10 s  it climbs across his mouth and eyes to his forehead (uv.y 0.34 to 0.76)
       2.10-3.55 s  it slides back down over his neck and shoulder (uv.y 0.76 to 0.30)
       3.55-4.40 s  it thins out and the photograph returns */
  const DUR = 4400;

  /** The state of the plume at k in 0..1. */
  const apply = (k) => {
    t = k;
    seed = k * 2.2;
    const up = ease(Math.min(1, Math.max(0, (k - 0.125) / 0.35)));      // 0.55-2.10 s
    const down = ease(Math.min(1, Math.max(0, (k - 0.475) / 0.33)));    // 2.10-3.55 s
    const y = 0.34 + up * 0.42 - down * 0.46;
    orb = [0.5 + Math.sin(k * Math.PI * 1.3) * 0.02, y];
    plume = k < 0.125 ? k / 0.125 : k > 0.80 ? Math.max(0, 1 - (k - 0.80) / 0.20) : 1;
  };

  const run = () => {
    if (calm.matches || !gl || swept) return;
    swept = true;
    sweeping = true;
    const start = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - start) / DUR);
      apply(k);
      draw();
      if (k < 1) raf = requestAnimationFrame(step);
      else {
        raf = 0;
        sweeping = false;
        armed = true;
        t = -1;
        plume = 0;
        orb = [target[0], target[1]];
        draw();
        if (hover) follow();
        else rest();
      }
    };
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(step);
  };

  const start = () => {
    if (started) return;
    started = true;
    try {
      if (!setup()) return;
    } catch (err) {
      console.error("portrait:", err && err.message);
      return;
    }
    upload();
    canvas.classList.add("on");
    photo.classList.add("behind");
    draw();
    addEventListener("resize", () => { if (!raf) draw(); });
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible && !raf && t < 0) draw();
    }, { threshold: 0.15 });
    io.observe(box);
    /* The opening owns the screen; the picture behind it is ready the moment the curtain
       starts to lift, so the sweep starts there and the plume answers a touch from that
       same instant. No fixed wait: on a visit without the opening he is on the picture at
       once, and a stuck opening still hands over at 9 s. */
    const live = () => {
      armed = true;
      if (visible && !sweeping) run();
    };
    addEventListener("ke:intro-lift", live);
    addEventListener("ke:intro-done", live);
    if (!document.querySelector("[data-intro-box]")) setTimeout(live, 400);
    else setTimeout(live, 4000);
    // the metal pass needs its height field; it is not on the critical path
    if ("requestIdleCallback" in window) requestIdleCallback(loadShade, { timeout: 2500 });
    else setTimeout(loadShade, 1200);
    calm.addEventListener("change", () => { if (!raf) draw(); });
    // the canvas never takes a click; the pointer is tracked on the document
    const move = (e) => { const p = e.touches ? e.touches[0] : e; if (p) track(p.clientX, p.clientY); };
    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerdown", move, { passive: true });
    document.addEventListener("touchmove", move, { passive: true });
    document.addEventListener("pointerleave", () => { hover = false; if (armed) follow(); });
    // a lifted finger lets go of him: the liquid goes back to the plain photograph
    const release = () => { hover = false; if (armed) follow(); else rest(); };
    document.addEventListener("pointerup", release, { passive: true });
    document.addEventListener("pointercancel", release, { passive: true });
    document.addEventListener("touchend", release, { passive: true });
    document.addEventListener("touchcancel", release, { passive: true });
    addEventListener("blur", () => { hover = false; if (armed) follow(); });
  };

  /* The portrait paints first and the metal is built behind it: a phone should never wait
     on a shader for the photograph to appear. */
  const later = () => {
    if ("requestIdleCallback" in window) requestIdleCallback(start, { timeout: 700 });
    else setTimeout(start, 120);
  };
  if (photo.complete && photo.naturalWidth) later();
  else photo.addEventListener("load", later, { once: true });
})();
