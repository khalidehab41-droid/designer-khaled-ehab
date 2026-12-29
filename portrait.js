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
  uniform sampler2D ph;    // the photograph, background and all
  uniform sampler2D sh;    // the same picture, softened: a height field for the metal
  uniform float t;         // 1 while the sweep is running, negative when idle
  uniform vec2 orb;        // ball position, in uv
  uniform float orbA;      // ball strength 0..1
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

  /** The picture read as a soft height field, so the metal bends the room around it. */
  float shade(vec2 p) {
    return texture(sh, p).r;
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

    vec3 c = base;

    // the ball is the lens: inside its disc the picture reads as polished chrome, outside nothing changes
    if (t >= 0.) {
      vec2 q = (uv - orb) * vec2(1. / AR, 1.);
      float d = length(q);
      float r = 0.105;
      float inside = (1.0 - smoothstep(r - 0.004, r, d)) * orbA * metal;
      if (inside > 0.0) {
        float z = sqrt(max(r * r - d * d, 0.)) / r;
        vec3 nrm = normalize(vec3(q / r, z));
        vec3 rr = reflect(vec3(0., 0., -1.), nrm);
        vec3 mirror = env(rr) * (0.42 + 1.55 * L);                     // the room, bent by the ball
        mirror += vec3(0.70, 0.78, 1.0) * pow(1. - z, 3.0) * 0.30;
        mirror += vec3(0.55, 0.30, 1.0) * pow(1. - z, 2.2) * 0.45;     // the violet rim
        vec3 Ld = normalize(vec3(-0.38, 0.48, 0.79));
        mirror += vec3(1.0) * pow(max(dot(rr, Ld), 0.), 45.) * 2.20;   // one window, sharp
        mirror = mix(mirror, vec3(1.0, 0.99, 0.97), pow(max(dot(nrm, Ld), 0.), 30.) * 0.35);
        c = mix(c, mirror, inside);
      }
    }

    o = vec4(c, 1.);
  }`;

  let gl = null;
  let prog = null;
  let tex = null;
  let shadeTex = null;
  const u = {};
  let started = false;
  let visible = true;
  let raf = 0;
  let t = -1;
  let orb = [0.48, 1.2];
  let orbA = 0;
  let metal = 0;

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
    for (const name of ["ph", "sh", "t", "orb", "orbA", "metal"]) u[name] = gl.getUniformLocation(p, name);
    gl.uniform1i(u.ph, 0);
    gl.uniform1i(u.sh, 1);
    tex = makeTex(0);
    shadeTex = makeTex(1);
    return true;
  };

  const upload = () => {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
    if (shadeImg.complete && shadeImg.naturalWidth) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, shadeTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shadeImg);
    }
  };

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
    if (!(shadeImg.complete && shadeImg.naturalWidth))
      shadeImg.addEventListener("load", () => { if (!raf) { upload(); draw(); } }, { once: true });
    canvas.classList.add("on");
    photo.classList.add("behind");
    draw();
    addEventListener("resize", () => { if (!raf) draw(); });
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible && !raf && t < 0) draw();
    }, { threshold: 0.15 });
    io.observe(box);
    // the sweep waits for the opening to finish
    const wait = html.dataset.intro ? 5200 : 900;
    setTimeout(() => { if (visible) run(); }, wait);
    calm.addEventListener("change", () => { if (!raf) draw(); });
  };

  if (photo.complete && photo.naturalWidth) start();
  else photo.addEventListener("load", start, { once: true });
})();
