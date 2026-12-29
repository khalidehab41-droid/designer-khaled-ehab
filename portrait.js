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
  uniform float t;         // 1 while the sweep is running, negative when idle
  uniform vec2 orb;        // ball position, in uv
  uniform float orbA;      // ball strength 0..1
  uniform float metal;     // how much of the ball is chrome 0..1

  const float AR = 1300.0 / 1060.0;   // width over height of the portrait

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { return noise(p * 5.) * 0.62 + noise(p * 11.) * 0.28 + noise(p * 23.) * 0.10; }

  /** What the chrome is reflecting: his room. A dark ceiling, cold blue walls, the neon
      signs either side, the violet spill off the desk. */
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
    vec4 base = texture(ph, uv);
    float a = base.a;
    if (a < 0.004) { o = vec4(0.); return; }
    vec3 c = base.rgb;

    // the ball is the lens: inside its disc, the part of him it passes over reads as polished
    // chrome; outside the disc nothing changes at all
    if (t >= 0.) {
      vec2 q = (uv - orb) * vec2(AR, 1.);
      float d = length(q);
      float r = 0.185;
      float inside = (1.0 - smoothstep(r - 0.003, r, d)) * orbA * metal;
      if (inside > 0.0) {
        float z = sqrt(max(r * r - d * d, 0.)) / r;
        vec3 nrm = normalize(vec3(q / r, z));
        vec2 rip = vec2(fbm(q * 6.0 + vec2(0., 2.3)), fbm(q * 6.0 + 7.1)) - 0.5;
        nrm = normalize(nrm + vec3(rip * 0.10, 0.));
        vec3 rr = reflect(vec3(0., 0., -1.), nrm);
        vec3 Ld = normalize(vec3(-0.38, 0.48, 0.79));
        float f = pow(1.0 - z, 2.0);          // fresnel: strongest at the rim

        // clear glass: what is under the ball, seen through it, inverted and magnified
        vec2 local = -(uv - orb) * (0.55 + 1.05 * (1.0 - z));
        vec3 glass = texture(ph, clamp(orb + local, vec2(0.004), vec2(0.996))).rgb;

        // the chrome lives in the refraction: the room bent around the sphere, banded and hard
        vec3 refl = env(rr);
        refl = pow(clamp(refl, 0.0, 1.0), vec3(1.25)) * 1.75;          // hard, banded, metallic
        vec3 col = glass * (0.86 + 0.14 * z) + 0.02;
        col += refl * (0.78 + 1.05 * f);                               // the chrome inside the glass
        col += vec3(0.30, 0.46, 0.95) * smoothstep(0.15, 0.85, dot(nrm, Ld)) * 0.28;  // the monitors in the metal
        col += vec3(1.0) * pow(max(dot(rr, Ld), 0.), 45.) * 2.30;      // one hard window glint
        col += vec3(0.95, 0.97, 1.0) * pow(max(0., -nrm.y), 7.0) * pow(1.0 - z, 1.4) * 0.85;  // caustic under the glass
        col += vec3(0.62, 0.34, 1.0) * f * 0.50;                       // violet rim off the desk
        col += vec3(1.0) * smoothstep(0.90, 0.995, 1.0 - z) * 0.40;    // a thin bright edge
        col = col / (1.0 + 0.55 * col);                                // a soft roll-off, so nothing blows out
        col *= mix(0.74, 1.0, smoothstep(0.0, 0.16, z));               // darker contact at the rim
        c = mix(c, clamp(col, 0.0, 1.0), inside * 0.94);
      }
    }

    o = vec4(c * a, a);   // premultiplied: everything outside him stays transparent
  }`;

  let gl = null;
  let prog = null;
  let tex = null;
  const u = {};
  let started = false;
  let visible = true;
  let raf = 0;
  let t = -1;
  let orb = [0.48, 1.2];
  let orbA = 0;
  let metal = 0;
  let introDone = false;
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
    for (const name of ["ph", "t", "orb", "orbA", "metal"]) u[name] = gl.getUniformLocation(p, name);
    gl.uniform1i(u.ph, 0);
    tex = makeTex(0);
    return true;
  };

  const upload = () => {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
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
    gl.uniform1f(u.orbA, orbA);
    gl.uniform1f(u.metal, metal);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  /* ---------- the ball follows the pointer ---------- */

  /** The ball sits under the pointer, wherever it passes over him. */
  const follow = () => {
    if (raf || calm.matches || !gl || !introDone) return;
    const step = () => {
      const dx = target[0] - orb[0];
      const dy = target[1] - orb[1];
      orb = [orb[0] + dx * 0.20, orb[1] + dy * 0.20];
      const want = hover ? 1 : 0;
      orbA += (want - orbA) * 0.16;
      metal = 1;
      t = 1;
      draw();
      const still = Math.abs(dx) < 0.0012 && Math.abs(dy) < 0.0012;
      if (still && ((hover && Math.abs(orbA - 1) < 0.004) || (!hover && orbA < 0.004))) {
        if (!hover) { orbA = 0; draw(); }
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
    if (near !== hover) hover = near;
    if (introDone && visible) follow();
  };

  /* ---------- the sweep ---------- */

  const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

  const DUR = 3000;

  /** The state of the sweep at k in 0..1. */
  const apply = (k) => {
    const fall = ease(Math.min(1, Math.max(0, (k - 0.06) / 0.60)));
    t = 1;
    orb = [0.512 + Math.sin(fall * Math.PI * 1.6) * 0.028, -0.15 + fall * 1.35];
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
        raf = 0;
        introDone = true;
        t = -1;
        metal = 0;
        orbA = 0;
        orb = [target[0], target[1]];
        draw();
        if (hover) follow();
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
    // the sweep waits for the opening to finish
    const wait = html.dataset.intro ? 5200 : 900;
    setTimeout(() => { if (visible) run(); }, wait);
    calm.addEventListener("change", () => { if (!raf) draw(); });
    // the canvas never takes a click; the pointer is tracked on the document
    const move = (e) => { const p = e.touches ? e.touches[0] : e; if (p) track(p.clientX, p.clientY); };
    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerdown", move, { passive: true });
    document.addEventListener("touchmove", move, { passive: true });
    document.addEventListener("pointerleave", () => { hover = false; if (introDone) follow(); });
    addEventListener("blur", () => { hover = false; if (introDone) follow(); });
  };

  if (photo.complete && photo.naturalWidth) start();
  else photo.addEventListener("load", start, { once: true });
})();
