// main.js — page behaviour. Everything here is opt-in and cheap: no libraries,
// no scroll listeners that measure layout, and one rAF at a time.
const prefersStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- hero background ------------------------------------------------ */

// loaded late so a missing aurora never blocks the rest of the page
const aurora = document.getElementById("aurora");
if (aurora) {
  import("./aurora.js")
    .then(({ startAurora }) => startAurora(aurora))
    .catch(() => aurora.remove());
}

/* ---------- reveal on scroll ----------------------------------------------- */

const io = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("is-in");
      io.unobserve(entry.target);
    }
  },
  { rootMargin: "0px 0px -12% 0px", threshold: 0.15 }
);

document.querySelectorAll("[data-reveal], [data-reveal-group]").forEach((el) => io.observe(el));

/* ---------- which section am I in ------------------------------------------ */

const links = [...document.querySelectorAll('.rail nav a[href^="#"], .topbar nav a[href^="#"]')];
const byId = new Map(links.map((a) => [a.getAttribute("href").slice(1), a]));

const spy = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      for (const a of links) a.classList.remove("is-current");
      const hit = byId.get(entry.target.id);
      if (hit) hit.classList.add("is-current");
    }
  },
  { rootMargin: "-45% 0px -45% 0px" }
);

document.querySelectorAll("main section[id]").forEach((s) => spy.observe(s));

/* ---------- demo bot ------------------------------------------------------- */

const log = document.getElementById("chatLog");
const form = document.getElementById("chatForm");
const input = document.getElementById("chatInput");

const replies = {
  "/skills": "HTML, CSS, Python, JavaScript and React.js. Python does most of the bot work, React only when a page actually needs it.",
  "/work": "Solid Penuh Ratman Store (founder, 1y 8m), Harbid Store (co-founder, 3m), Zyre Bot Development (manager + dev, 1m), Aishu Studio (founder, running now).",
  "/servers": "Two of them. Aishu Studio for project work, Aishu Playground for hanging out. Links are further down this page.",
  "/hire": "Join Aishu Playground and DM me. Tell me what the bot should do and what breaks if it does nothing — that second part is usually the real spec.",
  "/help": "Commands: /skills, /work, /servers, /hire. Typing anything else gets you my best guess.",
  "/hi": "Hey. Ask me something real — /hire is the useful one."
};

function bubble(text, who = "bot") {
  const node = document.createElement("div");
  node.className = `msg msg--${who}`;

  const name = document.createElement("span");
  name.className = "who";
  name.textContent = who === "bot" ? "Aishu" : "you";
  node.append(name, document.createTextNode(text));

  log.append(node);
  log.scrollTo({ top: log.scrollHeight, behavior: prefersStill ? "auto" : "smooth" });
}

function answer(raw) {
  const cmd = raw.trim().toLowerCase();
  if (!cmd) return;

  bubble(raw.trim(), "me");

  const reply =
    replies[cmd] ||
    replies[cmd.split(/\s+/)[0]] ||
    `I don't have "${cmd}" wired up. Try /skills, /work, /servers or /hire.`;

  // the little typing gap is the only reason this feels like a bot
  window.setTimeout(() => bubble(reply), prefersStill ? 0 : 420);
}

document.getElementById("chips")?.addEventListener("click", (event) => {
  const chip = event.target.closest("[data-cmd]");
  if (!chip) return;
  answer(chip.dataset.cmd);
});

form?.addEventListener("submit", (event) => {
  event.preventDefault();
  answer(input.value);
  input.value = "";
  input.focus({ preventScroll: true });
});

/* ---------- spinning skill wheel ------------------------------------------ */

const wheel = document.getElementById("wheel");

if (wheel) {
  // devicon originals, self-hosted in assets/icons — no CDN round trip
  const skills = [
    { label: "HTML", icon: "assets/icons/html5.svg" },
    { label: "CSS", icon: "assets/icons/css3.svg" },
    { label: "Python", icon: "assets/icons/python.svg" },
    { label: "JavaScript", icon: "assets/icons/javascript.svg" },
    { label: "React.js", icon: "assets/icons/react.svg" },
  ];

  const tags = skills.map((skill, i) => {
    const el = document.createElement("img");
    el.className = "wheel-tag";
    el.src = skill.icon;
    el.alt = skill.label;
    el.width = 34;
    el.height = 34;
    el.decoding = "async";
    el.dataset.slot = String((360 / skills.length) * i);
    wheel.append(el);
    return el;
  });

  const IDLE_SPEED = 11; // deg per second — slow enough to read, alive enough to notice
  const FRICTION = 1.6; // how fast a throw bleeds back to idle speed
  const MAX_THROW = 720;

  let angle = -18;
  let velocity = IDLE_SPEED;
  let dragging = false;
  let lastX = 0;
  let lastMove = 0;
  let raf = 0;
  let lastFrame = 0;
  let inView = true;

  function paint() {
    const radius = wheel.clientWidth * 0.36;
    for (const el of tags) {
      const slot = ((Number(el.dataset.slot) + angle) * Math.PI) / 180;
      const x = Math.cos(slot) * radius;
      const y = Math.sin(slot) * radius;
      // depth fake: things at the back get smaller and dimmer
      const depth = (Math.sin(slot) + 1) / 2;
      el.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${0.72 + depth * 0.34})`;
      el.style.opacity = String(0.4 + depth * 0.6);
      el.style.zIndex = String(1 + Math.round(depth * 4));
    }
  }

  function frame(now) {
    if (!lastFrame) lastFrame = now;
    const dt = Math.min(64, now - lastFrame) / 1000;
    lastFrame = now;

    if (!dragging) {
      // ease back toward the idle drift after a throw
      const target = IDLE_SPEED;
      velocity += (target - velocity) * Math.min(1, dt * FRICTION);
      angle += velocity * dt;
      paint();
    }

    raf = inView && !document.hidden ? requestAnimationFrame(frame) : 0;
  }

  function run() {
    if (prefersStill || raf) return;
    lastFrame = 0;
    raf = requestAnimationFrame(frame);
  }

  function halt() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(
      (entries) => {
        inView = entries[0].isIntersecting;
        if (inView) run();
        else halt();
      },
      { rootMargin: "120px" }
    ).observe(wheel);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) halt();
    else run();
  });

  wheel.addEventListener("pointerdown", (event) => {
    dragging = true;
    lastX = event.clientX;
    lastMove = event.timeStamp;
    wheel.setPointerCapture(event.pointerId);
  });

  wheel.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    const dx = event.clientX - lastX;
    const dt = Math.max(12, event.timeStamp - lastMove);
    angle += dx * 0.7;
    // px/ms -> deg/s, clamped so a fast flick doesn't become a blur
    velocity = Math.max(-MAX_THROW, Math.min(MAX_THROW, (dx * 0.7 / dt) * 1000));
    lastX = event.clientX;
    lastMove = event.timeStamp;
    paint();
  });

  const release = () => {
    if (!dragging) return;
    dragging = false;
    lastFrame = 0;
    if (Math.abs(velocity) < IDLE_SPEED) velocity = IDLE_SPEED;
    run();
  };

  wheel.addEventListener("pointerup", release);
  wheel.addEventListener("pointercancel", release);
  wheel.addEventListener("pointerleave", release);

  paint();
  run();
}

/* ---------- cursor spotlight on cards ------------------------------------- */

// one delegated listener for every .spot card; writes two custom props only
let lastSpot = 0;
document.addEventListener(
  "pointermove",
  (event) => {
    if (event.pointerType !== "mouse") return;
    const now = performance.now();
    if (now - lastSpot < 40) return;
    lastSpot = now;

    const card = event.target.closest(".spot");
    if (!card) return;

    const rect = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    card.style.setProperty("--my", `${event.clientY - rect.top}px`);
  },
  { passive: true }
);
