(() => {
  "use strict";

  const html = document.documentElement;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = matchMedia("(max-width: 720px)");
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  if (!calm.matches) html.dataset.motion = "full";

  /* ---------- never show a stale build ----------
     Every deploy gets a new id. A page that is already open asks for the current
     one and, if it is behind, moves itself to the new build once. */
  const BUILD = html.dataset.build;
  if (BUILD) {
    // asked for once the page is up: it is housekeeping, and it must never take the link
    // or the main thread away from the picture on the first screen
    const ask = () => fetch(`version.json?t=${Date.now()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j || !j.build) return;
        if (j.build === BUILD) return sessionStorage.removeItem("ke-build");
        if (sessionStorage.getItem("ke-build") === j.build) return;
        sessionStorage.setItem("ke-build", j.build);
        const u = new URL(location.href);
        u.searchParams.set("b", j.build);
        location.replace(u.toString());
      })
      .catch(() => {});
    if (document.readyState === "complete") setTimeout(ask, 1500);
    else addEventListener("load", () => setTimeout(ask, 1500), { once: true });
  }

  /* ---------- theme ---------- */

  const themeBtn = document.querySelector("[data-theme-btn]");
  const setLabel = () => {
    const next = html.dataset.theme === "dark" ? "light" : "dark";
    themeBtn.setAttribute("aria-label", `Switch to ${next} mode`);
    themeBtn.title = `Switch to ${next} mode`;
  };
  setLabel();
  themeBtn.addEventListener("click", () => {
    const next = html.dataset.theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem("ke-theme", next);
    } catch (e) {}
    html.dataset.theme = next;
    setLabel();
    drawTurn();
  });

  /* ---------- header ---------- */

  const bar = document.querySelector(".bar");
  const pill = document.querySelector("[data-pill]");
  const blob = document.querySelector("[data-blob]");
  const bot = document.querySelector("[data-bot-box]");
  const brand = document.querySelector("[data-brand]");
  const links = [...document.querySelectorAll(".nav a[data-id]")];
  const menuBtn = document.querySelector("[data-menu]");
  const sheet = document.getElementById("site-menu");

  const bands = [...document.querySelectorAll("[data-tone]")].filter((el) => el !== bar);
  const nav = document.querySelector(".nav");
  const spot = (id) => {
    const target = links.find((a) => a.dataset.id === id && a.offsetWidth);
    const box = pill.getBoundingClientRect();
    const navBox = nav.getBoundingClientRect();
    const b = (target || brand).getBoundingClientRect();
    return {
      x: b.left - navBox.left,
      w: target ? b.width : 0,
      mid: b.left - box.left + (target ? b.width / 2 : 27),
      on: target ? 1 : 0,
    };
  };
  const put = (s) => {
    blob.style.transform = `translateX(${s.x}px)`;
    blob.style.width = `${s.w}px`;
    blob.style.opacity = String(s.on);
    blob.style.visibility = s.on ? "visible" : "hidden";
    bot.style.transform = `translateX(${s.mid}px)`;
    bot.style.visibility = "visible";
  };

  const startOf = (id) => {
    const lead = document.querySelector(`[data-leads="${id}"]`);
    return (lead && lead.offsetHeight ? lead : document.getElementById(id))?.getBoundingClientRect().top ?? 1e9;
  };

  let here = null;
  const readHeader = () => {
    bar.dataset.top = String(scrollY < 40);

    let tone = "paper";
    for (const b of bands) {
      if (b.getBoundingClientRect().top <= 44) tone = b.dataset.tone || "paper";
    }
    bar.dataset.tone = tone;

    let id = "";
    for (const n of ["about", "skills", "work", "education", "contact"]) {
      if (startOf(n) < innerHeight * 0.45) id = n;
    }
    if (id !== here) {
      here = id;
      links.forEach((a) => (a.dataset.id === id ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
      put(spot(id));
      if (id) {
        bar.dataset.hop = "false";
        requestAnimationFrame(() => (bar.dataset.hop = "true"));
        setTimeout(() => (bar.dataset.hop = "false"), 700);
      }
    } else {
      put(spot(id));
    }
  };

  addEventListener("resize", () => {
    readHeader();
    readSkills();
    measureTurn();
    readCards();
    readLit();
  });

  const openMenu = (on) => {
    bar.dataset.open = String(on);
    menuBtn.setAttribute("aria-expanded", String(on));
    menuBtn.setAttribute("aria-label", on ? "Close menu" : "Open menu");
    document.body.style.overflow = on ? "hidden" : "";
  };
  menuBtn.addEventListener("click", () => openMenu(bar.dataset.open !== "true"));
  sheet.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => openMenu(false)));
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && bar.dataset.open === "true") {
      openMenu(false);
      menuBtn.focus();
    }
  });
  matchMedia("(min-width: 961px)").addEventListener("change", (e) => e.matches && openMenu(false));

  /* ---------- hero: the pointer finds the second layer ---------- */

  const hero = document.querySelector(".hero");
  const letters = [...document.querySelectorAll(".hero .first, .hero .last")];
  const at = { x: 0, y: 0, r: 0, tr: 0, on: false };
  let frame = 0;

  const paint = () => {
    for (const w of letters) {
      const b = w.getBoundingClientRect();
      w.style.setProperty("--px", `${at.x - b.left}px`);
      w.style.setProperty("--py", `${at.y - b.top}px`);
      w.style.setProperty("--pr", `${at.r}px`);
    }
  };
  const tick = () => {
    const d = at.tr - at.r;
    at.r += d * 0.16;
    if (Math.abs(d) < 0.6) {
      at.r = at.tr;
      frame = 0;
      paint();
      return;
    }
    paint();
    frame = requestAnimationFrame(tick);
  };
  const near = (e, forced) => {
    if (!forced && e.pointerType !== "mouse") return;
    if (at.tr < 1) {
      at.r = 0;
      paint();
    }
    at.x = e.clientX;
    at.y = e.clientY;
    at.tr = innerHeight * 0.24;
    if (!frame) frame = requestAnimationFrame(tick);
  };
  const away = () => {
    at.tr = 0;
    if (!frame) frame = requestAnimationFrame(tick);
  };
  if (!calm.matches && hero) {
    hero.addEventListener("pointermove", near, { passive: true });
    hero.addEventListener("pointerleave", away);

    // On a touch screen a finger on his image plays with the liquid and nothing else.
    // The gesture is captured here, so it can never turn into a page scroll.
    const him = hero.querySelector(".who");
    if (him) {
      him.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        near(e, true);
      }, { passive: false });
      him.addEventListener("pointermove", (e) => {
        if (e.pointerType === "mouse") return;
        e.preventDefault();
        near(e, true);
      }, { passive: false });
      him.addEventListener("pointerup", away);
      him.addEventListener("pointercancel", away);
      him.addEventListener("pointerleave", away);
      him.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
    }
  }

  /* ---------- about: the words light up as they rise ---------- */

  const lit = document.querySelector("[data-lit]");
  let words = [];
  if (lit) {
    words = lit.textContent.trim().split(/\s+/);
    lit.textContent = "";
    words.forEach((w) => {
      const s = document.createElement("span");
      s.textContent = w + " ";
      lit.appendChild(s);
    });
    words = [...lit.children];
    if (!calm.matches) html.dataset.lit = "on";
  }
  const readLit = () => {
    if (!lit || calm.matches) return;
    const r = lit.getBoundingClientRect();
    const start = innerHeight * 0.78;
    const end = innerHeight * 0.52;
    const p = clamp((start - r.top) / (start - end + r.height));
    const n = words.length;
    words.forEach((s, i) => s.classList.toggle("on", p > (i + 0.5) / n));
  };

  /* ---------- skills: which layer is being talked about ---------- */

  const layers = document.querySelector("[data-layers]");
  const groups = layers ? [...layers.querySelectorAll(".group")] : [];
  const stage = layers ? layers.querySelector("[data-stage]") : null;
  const small = matchMedia("(max-width: 900px)");
  const readSkills = () => {
    if (!stage) return;
    const line = innerHeight * (small.matches ? 0.8 : 0.62);
    let state = "closed";
    for (const g of groups) if (g.getBoundingClientRect().top < line) state = g.dataset.layer;
    if (small.matches && state !== "all" && state !== "closed") state = "frame";
    if (stage.dataset.at !== state) stage.dataset.at = state;
  };

  /* The three cards open out the moment the section shows up, not when the first
     row reaches the reading line: on a phone he sees the stack already spread. */
  if (stage) {
    const skills = stage.closest("section");
    if (skills && "IntersectionObserver" in window) {
      new IntersectionObserver(
        (entries) => {
          for (const e of entries) stage.classList.toggle("is-open", e.isIntersecting);
        },
        { rootMargin: "0px 0px -30% 0px", threshold: 0 }
      ).observe(skills);
    }
  }

  /* ---------- the three cards play his edits ----------
     Muted and inline so a phone plays them with no tap. They load only when the section
     is close, and they stop when it is out of view. */

  const clips = [...document.querySelectorAll(".panel-sheet .clip")];
  if (clips.length && !calm.matches) {
    const fmt = (n) => {
      if (!isFinite(n)) return "0:00";
      const s = Math.floor(n);
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    };
    const watched = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const v = e.target;
          const sheet = v.closest(".panel-sheet");
          if (e.isIntersecting) {
            if (!v.dataset.ready) {
              v.dataset.ready = "1";
              if (!v.getAttribute("src") && v.dataset.src) v.src = v.dataset.src;
              v.load();
            }
            const go = v.play();
            if (go && go.then) go.then(() => { v.classList.add("on"); if (sheet) sheet.classList.add("is-playing"); }).catch(() => {});
          } else {
            v.pause();
          }
        }
      },
      { rootMargin: "320px 0px", threshold: 0.01 }
    );
    clips.forEach((v) => {
      watched.observe(v);
      const sheet = v.closest(".panel-sheet");
      const tc = sheet && sheet.querySelector(".tc");
      const bar = sheet && sheet.querySelector(".bar-time i");
      if (!tc) return;
      v.addEventListener("loadedmetadata", () => { tc.textContent = `0:00 / ${fmt(v.duration)}`; });
      v.addEventListener("timeupdate", () => {
        tc.textContent = `${fmt(v.currentTime)} / ${fmt(v.duration)}`;
        if (bar) bar.style.width = `${(v.currentTime / (v.duration || 1)) * 100}%`;
      });
    });
  }

  /* ---------- WORK: the word grows until the screen is inside the K ---------- */

  const turn = document.querySelector(".turn");
  const canvas = turn ? turn.querySelector(".canvas") : null;
  const ctx = canvas ? canvas.getContext("2d") : null;
  const wordEl = turn ? turn.querySelector(".word") : null;
  let tw = 0;
  let th = 0;
  let turnTop = 0;
  let turnRange = 1;

  const drawTurn = () => {
    if (!ctx) return;
    const p = clamp(turnProgress() * 1.5);
    turn.dataset.tone = p > 0.9 ? "paper" : "night";
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = html.dataset.theme === "dark" ? "#1a1430" : "#f4f4f8";
    ctx.globalAlpha = 1 - clamp((p - 1.02) / 0.3);
    if (p >= 0.985) {
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return;
    }
    // the word is drawn in the page's ink, not its background, so it reads like the recording
    ctx.fillStyle = html.dataset.theme === "dark" ? "#f2f0ff" : "#151222";
    const family = getComputedStyle(wordEl).fontFamily;
    const size = Math.min(tw * 0.36, th * 0.62);
    ctx.font = `600 ${size}px ${family}`;
    ctx.textBaseline = "alphabetic";
    const full = ctx.measureText("WORK").width;
    const cap = size * 0.7;
    const fx = ctx.measureText("WOR").width + size * 0.135 - full / 2;
    const grow = Math.pow(p, 1.6);
    const z = Math.exp(Math.log(46) * grow);
    const m = (z - 46) / (1 - 46);
    const dpr = canvas.width / tw;
    ctx.setTransform(z * dpr, 0, 0, z * dpr, (tw / 2 + fx * m - fx * z) * dpr, (th / 2) * dpr);
    ctx.fillText("WORK", -full / 2, cap / 2);
  };

  const turnProgress = () => clamp((scrollY - turnTop) / turnRange);

  const measureTurn = () => {
    if (!canvas) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    tw = canvas.clientWidth;
    th = canvas.clientHeight;
    canvas.width = Math.round(tw * dpr);
    canvas.height = Math.round(th * dpr);
    turnTop = turn.getBoundingClientRect().top + scrollY;
    turnRange = Math.max(1, turn.offsetHeight - innerHeight);
    drawTurn();
  };
  if (document.fonts) document.fonts.ready.then(measureTurn);

  /* ---------- work: each sheet darkens under the next ---------- */

  const cards = [...document.querySelectorAll("[data-card]")];
  const readCards = () => {
    cards.forEach((card, i) => {
      const next = cards[i + 1];
      if (!next) return;
      const r = card.getBoundingClientRect();
      const n = next.getBoundingClientRect();
      const cover = clamp((r.top + r.height - n.top) / r.height);
      card.style.setProperty("--cover", cover.toFixed(3));
      card.style.setProperty("--shade", (cover * 0.55).toFixed(3));
    });
  };

  /* ---------- skills: each slab travels as its part of the section passes ----------
     Scroll position is the only driver: no timer, no hover, so a finger gets the whole
     motion. Each tablet enters low and tilted, crosses the column diagonally while it
     turns to face him, and leaves as the next one comes in; the words beside it settle
     back as it goes. It costs nothing until the section is near the screen. */
  const skillGroups = [...document.querySelectorAll(".skills .group")];
  const smoothstep = (a, b, x) => {
    const k = clamp((x - a) / (b - a));
    return k * k * (3 - 2 * k);
  };
  const scrubSkills = () => {
    if (!skillGroups.length || calm.matches || narrow.matches) return;
    const vh = innerHeight;
    for (const g of skillGroups) {
      const card = g.querySelector(".tech-card");
      if (!card) continue;
      const r = g.getBoundingClientRect();
      if (r.bottom < -vh * 0.25 || r.top > vh * 1.25) continue;
      const w = card.offsetWidth || 200;
      // 0 as the group's top reaches the bottom of the screen, 1 once it has gone past the top
      const p = clamp((vh * 0.92 - r.top) / (vh * 0.92 + r.height * 0.62));
      card.style.setProperty("--tx", `${((-0.62 + 0.78 * p) * w).toFixed(1)}px`);
      card.style.setProperty("--tvy", `${(74 - 138 * p).toFixed(1)}px`);
      card.style.setProperty("--ry", `${(-42 + 54 * p).toFixed(1)}deg`);
      card.style.setProperty("--rx", `${(46 - 20 * p).toFixed(1)}deg`);
      card.style.setProperty("--rz", `${(-26 + 17 * p).toFixed(1)}deg`);
      card.style.setProperty("--psc", (0.86 + 0.16 * p).toFixed(3));
      g.style.setProperty("--fade", (1 - 0.45 * smoothstep(0.72, 1, p)).toFixed(3));
    }
  };

  /* ---------- contact: one sentence, then WhatsApp or email ---------- */

  const form = document.querySelector("[data-form]");
  const wa = document.querySelector("[data-whatsapp]");
  const mail = document.querySelector("[data-email]");
  const update = () => {
    if (!form) return;
    const name = form.querySelector("[data-name]").value.trim();
    const need = form.querySelector("[data-need]").value;
    const budget = form.querySelector("[data-budget]").value;
    const when = form.querySelector("[data-when]").value;
    const more = form.querySelector("[data-more]").value.trim();
    const text = [`Hi Khaled,${name ? ` I'm ${name}.` : ""} I need ${need}, ${budget}, ${when}.`, more].filter(Boolean).join("\n\n");
    const field = form.querySelector("[data-name]");
    field.style.width = `${Math.max(9, field.value.length + 1)}ch`;
    wa.href = `https://wa.me/201013552081?text=${encodeURIComponent(text)}`;
    const subject = need === "a video editor on our team" ? "A role on our team" : "A project";
    mail.href = `mailto:khalidehab41@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
  };
  if (form) {
    form.addEventListener("input", update);
    form.addEventListener("submit", (e) => e.preventDefault());
    update();
  }
  const risers = document.querySelectorAll("[data-rise]");
  if (risers.length) {
    if (calm.matches) {
      risers.forEach((c) => c.classList.add("in"));
    } else if ("IntersectionObserver" in window) {
      const rise = new IntersectionObserver((rows) => {
        rows.forEach((r) => {
          if (r.isIntersecting) {
            r.target.classList.add("in");
            rise.unobserve(r.target);
          }
        });
      }, { rootMargin: "0px 0px -6% 0px", threshold: 0.08 });
      risers.forEach((c) => rise.observe(c));
    } else {
      risers.forEach((c) => c.classList.add("in"));
    }
  }

  const techCards = document.querySelectorAll(".tech-card");
  if (techCards.length) {
    if (calm.matches) {
      techCards.forEach((c) => c.classList.add("in"));
    } else if ("IntersectionObserver" in window) {
      document.documentElement.dataset.io = "1";
      const seen = new IntersectionObserver((rows) => {
        rows.forEach((r) => {
          if (r.isIntersecting) {
            r.target.classList.add("in");
            seen.unobserve(r.target);
          }
        });
      }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
      techCards.forEach((c) => seen.observe(c));
    } else {
      techCards.forEach((c) => c.classList.add("in"));
    }
  }

  const copy = document.querySelector("[data-copy]");
  if (copy) {
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText("khalidehab41@gmail.com");
        copy.textContent = "Copied";
        setTimeout(() => (copy.textContent = "Copy email"), 1800);
      } catch (e) {
        copy.textContent = "khalidehab41@gmail.com";
      }
    });
  }

  /* ---------- one scroll loop ---------- */

  let queued = false;
  const all = () => {
    queued = false;
    readHeader();
    readSkills();
    drawTurn();
    readCards();
    scrubSkills();
    readLit();
  };
  const ask = () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(all);
    }
  };
  /* ---------- the page takes its tint from the card in view ---------- */

  const workSec = document.querySelector(".work");
  const tintCards = [...document.querySelectorAll(".work .look[data-tint]")];
  if (workSec && tintCards.length) {
    const tintFor = (c) =>
      html.dataset.theme === "dark" ? c.dataset.tintDark || c.dataset.tint : c.dataset.tint;
    const paint = () => {
      /* the last card whose top edge has passed the line: with the sheets stacked,
         that is the one covering the screen */
      const line = innerHeight * 0.45;
      let best = null;
      for (const c of tintCards) if (c.getBoundingClientRect().top <= line) best = c;
      if (!best) {
        workSec.style.removeProperty("--tint");
        return;
      }
      const v = tintFor(best);
      if (workSec.style.getPropertyValue("--tint") !== v) workSec.style.setProperty("--tint", v);
    };
    addEventListener("scroll", paint, { passive: true });
    addEventListener("resize", paint);
    addEventListener("load", paint);
    new MutationObserver(paint).observe(html, { attributes: true, attributeFilter: ["data-theme"] });
    paint();
  }

  addEventListener("scroll", ask, { passive: true });
  addEventListener("load", all);
  all();
  setTimeout(all, 400);
})();
