/* The liquid-metal pass over the portrait.

   A chrome ball rises through the photograph and turns the figure to polished metal as it
   passes, then the metal settles back. The room behind him keeps its own light: the change
   is held to him by a soft silhouette mask. Pointing at the photo brings the metal back
   under the pointer. Without WebGL the plain photograph stays. */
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
  uniform sampler2D ph;    // the photograph, background and all
  uniform sampler2D mk;    // him: white where the figure is, feathered
  uniform sampler2D sh;    // the same picture, softened: a height field for the metal
  uniform float t;         // 1 while the sweep is running, negative when idle
  uniform vec2 orb;        // ball position, in uv
  uniform float orbA;      // ball strength 0..1
  uniform vec2 ptr;        // pointer position, in uv
  uniform float ptrA;      // pointer strength 0..1
  uniform float metal;     // how much of the figure is metal 0..1

  const float AR = 0.75;   // width over height of the card
  const vec3 W = vec3(0.299, 0.587, 0.114);

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { return noise(p * 5.) * 0.62 + noise(p * 11.) * 0.28 + noise(p * 23.) * 0.10; }

  float luma(vec3 c) { return dot(c, W); }

  /** The picture read as a soft height field, so the metal bends the room around him. */
  float shade(vec2 p) {
    return texture(sh, p).r * texture(mk, p).r;
  }

  /** What the chrome is reflecting: his room. A dark ceiling, cold blue walls, the two neon
      signs either side and the violet spill off the desk. */
  vec3 env(vec3 r) {
    float y = r.y;
    vec3 c = vec3(0.030, 0.036, 0.072);
    c += vec3(0.86, 0.91, 1.00) * exp(-abs(y - 0.42) * 22.) * 0.90;   // a ceiling strip
    c += vec3(0.25, 0.50, 1.00) * exp(-abs(y - 0.16) * 17.) * 0.70;   // the monitors
    c += vec3(0.55, 0.22, 1.00) * exp(-abs(y + 0.10) * 15.) * 0.80;   // the violet desk edge
    c += vec3(0.90, 0.95, 1.00) * exp(-abs(y + 0.55) * 20.) * 0.40;   // floor bounce
    float s = smoothstep(0.35, 0.75, abs(r.x));
    c += vec3(0.85, 0.90, 1.00) * s * smoothstep(-0.10, 0.60, y) * 1.10;  // the two signs
    c += vec3(1.0) * pow(max(y, 0.), 80.) * 1.20;                         // one hard glint
    return c;
  }

  void main() {
    vec3 base = texture(ph, uv).rgb;
    float him = smoothstep(0.22, 0.92, texture(mk, uv).r);

    // two scales of the softened picture as a height field, plus a slow liquid warp
    float s1 = shade(uv + vec2(0.018, 0.)) - shade(uv - vec2(0.018, 0.));
    float s2 = shade(uv + vec2(0., 0.018 * AR)) - shade(uv - vec2(0., 0.018 * AR));
    float f1 = shade(uv + vec2(0.007, 0.)) - shade(uv - vec2(0.007, 0.));
    float f2 = shade(uv + vec2(0., 0.007 * AR)) - shade(uv - vec2(0., 0.007 * AR));
    vec3 N = normalize(vec3(-(s1 * 0.80 + f1 * 0.20) * 3.4, -(s2 * 0.80 + f2 * 0.20) * 3.4, 1.0));
    vec2 liq = vec2(fbm(uv * 3.4 + 1.7), fbm(uv * 3.4 + 8.2)) - 0.5;
    N = normalize(N + vec3(liq * 0.32, 0.));
    vec3 R = reflect(vec3(0., 0., -1.), N);

    float L = texture(sh, uv).r;
    vec3 chrome = env(R) * (0.60 + 0.70 * L);
    chrome += vec3(0.70, 0.78, 1.0) * pow(1.0 - N.z, 4.0) * 0.16;        // grazing sheen

    // how much of him is metal right now
    float m = 0.;
    float rim = 0.;
    if (t >= 0.) {
      float wob = (fbm(uv * vec2(1.7, 0.75) + 2.3) - 0.5) * 0.075;
      float d = (uv.y - orb.y) + wob;
      m = (1.0 - smoothstep(-0.055, 0.030, d)) * metal;
      rim = exp(-abs(d) * 22.) * metal;
    }
    if (ptrA > 0.) {
      float dp = distance((uv - ptr) * vec2(1. / AR, 1.), vec2(0.));
      float p = 1.0 - smoothstep(0.13, 0.26, dp + (fbm(uv * vec2(2.2, 1.2)) - 0.5) * 0.09);
      m = max(m, p * ptrA);
      rim = max(rim, exp(-abs(dp - 0.20) * 16.) * ptrA);
    }
    m = clamp(m, 0., 1.) * him;
    rim *= him;

    vec3 c = mix(base, chrome, m);
    c += vec3(0.52, 0.28, 1.0) * rim * 0.34;
    c += vec3(0.70, 0.45, 1.0) * pow(rim, 5.) * 0.30;

    // the ball: a chrome sphere riding the edge of the change
    if (orbA > 0.) {
      vec2 q = (uv - orb) * vec2(1. / AR, 1.);
      float r = 0.072;
      float d = length(q);
      if (d < r) {
        float z = sqrt(max(r * r - d * d, 0.)) / r;
        vec3 nrm = normalize(vec3(q / r, z));
        vec3 rr = reflect(vec3(0., 0., -1.), nrm);
        vec3 bc = env(rr) * 1.10 + vec3(0.16, 0.20, 0.34);
        float fres = pow(1. - z, 2.0);
        bc += vec3(0.48, 0.28, 1.0) * fres * 1.00;
        vec3 Ldir = normalize(vec3(-0.40, 0.50, 0.77));
        float box = smoothstep(0.62, 0.96, dot(nrm, Ldir));      // the light, reflected
        bc = mix(bc, vec3(1.0, 0.99, 0.97), box * 0.85);
        bc += vec3(1.0) * pow(max(dot(rr, Ldir), 0.), 220.) * 2.2;
        bc += vec3(0.82, 0.90, 1.0) * pow(max(nrm.z, 0.), 2.) * 0.12;
        float edge = smoothstep(r, r * 0.86, d);
        c = mix(c, bc, edge * orbA);
      }
      // the light it throws on him as it comes
      c += vec3(0.40, 0.22, 0.85) * exp(-max(d - r, 0.) * 22.) * 0.14 * orbA * him;
    }

    o = vec4(c, 1.);
  }`;

  let gl = null;
  let prog = null;
  let tex = null;
  let maskTex = null;
  let shadeTex = null;
  const u = {};
  let started = false;
  let visible = true;
  let raf = 0;
  let t = -1;
  let orb = [0.48, 1.2];
  let orbA = 0;
  let metal = 0;
  let ptr = [0.5, 0.5];
  let ptrA = 0;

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
    for (const name of ["ph", "mk", "sh", "t", "orb", "orbA", "ptr", "ptrA", "metal"]) u[name] = gl.getUniformLocation(p, name);
    gl.uniform1i(u.ph, 0);
    gl.uniform1i(u.mk, 1);
    gl.uniform1i(u.sh, 2);
    tex = makeTex(0);
    maskTex = makeTex(1);
    shadeTex = makeTex(2);
    return true;
  };

  const upload = () => {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
    if (maskImg.complete && maskImg.naturalWidth) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, maskTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, maskImg);
    }
    if (shadeImg.complete && shadeImg.naturalWidth) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, shadeTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shadeImg);
    }
  };

  const maskImg = new Image();
  maskImg.src = "hero-mask.png";
  const shadeImg = new Image();
  shadeImg.src = "hero-shade.jpg";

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
    gl.uniform1f(u.orbA, orbA);
    gl.uniform2f(u.ptr, ptr[0], ptr[1]);
    gl.uniform1f(u.ptrA, ptrA);
    gl.uniform1f(u.metal, metal);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  /* ---------- the sweep ---------- */

  const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

  const DUR = 3000;

  /** The state of the sweep at k in 0..1. */
  const apply = (k) => {
    const fall = ease(Math.min(1, Math.max(0, (k - 0.06) / 0.60)));
    t = 1;
    orb = [0.48 + Math.sin(fall * Math.PI * 1.7) * 0.05, -0.12 + fall * 1.32];
    orbA = k < 0.05 ? k / 0.05 : k > 0.66 ? Math.max(0, 1 - (k - 0.66) / 0.09) : 1;
    metal = k < 0.80 ? 1 : Math.max(0, 1 - (k - 0.80) / 0.18);
  };

  const run = () => {
    if (calm.matches || !gl) return;
    const start = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - start) / DUR);
      apply(k);
      draw();
      if (k < 1) raf = requestAnimationFrame(step);
      else {
        t = -1;
        metal = 0;
        orbA = 0;
        draw();
        raf = 0;
      }
    };
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(step);
  };

  /* ---------- the pointer ---------- */

  let ptrRaf = 0;
  const onMove = (e) => {
    if (calm.matches) return;
    const r = box.getBoundingClientRect();
    ptr = [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height];
    ptrA = 1;
    if (!ptrRaf)
      ptrRaf = requestAnimationFrame(() => {
        ptrRaf = 0;
        if (!raf) draw();
      });
  };
  const onLeave = () => {
    ptrA = 0;
    if (!raf) draw();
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
    for (const img of [maskImg, shadeImg])
      if (!(img.complete && img.naturalWidth))
        img.addEventListener("load", () => { if (!raf) { upload(); draw(); } }, { once: true });
    canvas.classList.add("on");
    photo.classList.add("behind");
    draw();
    box.addEventListener("pointermove", onMove, { passive: true });
    box.addEventListener("pointerleave", onLeave, { passive: true });
    addEventListener("resize", () => { if (!raf) draw(); });
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible && !raf && t < 0) draw();
    }, { threshold: 0.15 });
    io.observe(box);
    // the sweep waits for the opening to finish
    const wait = html.dataset.intro ? 5200 : 900;
    setTimeout(() => { if (visible) run(); }, wait);
    calm.addEventListener("change", () => { ptrA = 0; if (!raf) draw(); });
  };

  if (photo.complete && photo.naturalWidth) start();
  else photo.addEventListener("load", start, { once: true });
})();
