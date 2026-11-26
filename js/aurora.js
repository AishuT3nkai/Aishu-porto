/**
 * aurora.js — zero-dependency ES module painting a soft aurora hero glow.
 * The canvas is transparent; the dark indigo page supplies the base colour.
 * Frame budget: a mid-range phone has ~8ms per frame to spare, so every
 * choice below stays inside it. DPR is capped at 1.5 because fill cost
 * scales with device-pixel area, not CSS pixels — beyond that the extra
 * sharpness is invisible on a blurred glow but costs ~2x the pixels.
 * Rendering is capped at 30fps, halving work versus 60Hz while the drift
 * is slow enough to be imperceptible. The loop is cancelled when the canvas
 * leaves the viewport (IntersectionObserver) or the tab is hidden, so an
 * off-screen hero costs zero frames. Reduced motion paints one static frame.
 */
const COLORS = ['#8fd3ff', '#ff9db8', '#6b5cff'];
const MAX_DPR = 1.5;
// The glow is a blur — nobody can see where the pixels are. Capping the
// backing store at 900px on the long edge cuts fill cost ~4x on a wide
// desktop with zero visible difference, which matters because three
// full-canvas radial fills are the whole frame budget.
const MAX_BACKING_PX = 900;
const FRAME_MS = 1000 / 30;
const RESIZE_DELAY_MS = 150;
const started = new WeakSet();

function hexToRgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
}

function makeBlobs(width, height) {
  const span = Math.max(width, height);
  return COLORS.map((color, i) => ({
    color,
    cx: 0.2 + i * 0.3, cy: 0.36 + (i % 2) * 0.3,
    phase: i * 2.1, speed: 0.05 + i * 0.013,
    orbitX: 0.15 + i * 0.035, orbitY: 0.12 + i * 0.04,
    radius: span * (0.44 + i * 0.06)
  }));
}

function drawBlob(ctx, blob, t, width, height) {
  const x = (blob.cx + Math.sin(t * blob.speed + blob.phase) * blob.orbitX) * width;
  const y = (blob.cy + Math.cos(t * blob.speed * 0.8 + blob.phase) * blob.orbitY) * height;
  const r = blob.radius * (1 + 0.07 * Math.sin(t * 0.11 + blob.phase));
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, hexToRgba(blob.color, 0.5));
  grad.addColorStop(0.45, hexToRgba(blob.color, 0.16));
  grad.addColorStop(1, hexToRgba(blob.color, 0));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function startAurora(canvas) {
  if (!canvas || started.has(canvas)) return;
  started.add(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let width = 1, height = 1, blobs = makeBlobs(width, height);
  let rafId = 0, lastTime = 0, running = false, inView = true, resizeTimer = 0;

  function paint(time) {
    ctx.clearRect(0, 0, width, height);
    blobs.forEach(function (b) { drawBlob(ctx, b, time, width, height); });
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    // never let the backing store exceed the pixel budget, even at dpr 2
    const budget = MAX_BACKING_PX / Math.max(width, height);
    const scale = Math.max(0.25, Math.min(dpr, budget));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    blobs = makeBlobs(width, height);
    if (motion.matches) paint(0);
  }

  function frame(now) {
    rafId = 0;
    if (!running) return;
    if (!lastTime) lastTime = now;
    const elapsed = now - lastTime;
    if (elapsed >= FRAME_MS) {
      lastTime = now - (elapsed % FRAME_MS);
      paint(now / 1000);
    }
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function sync() {
    const shouldRun = inView && !document.hidden && !motion.matches;
    if (shouldRun && !running) {
      running = true;
      lastTime = 0;
      rafId = requestAnimationFrame(frame);
    } else if (!shouldRun && running) {
      stop();
    }
  }

  function onMotionChange() { if (motion.matches) { stop(); paint(0); } else sync(); }

  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { resizeTimer = 0; resize(); }, RESIZE_DELAY_MS);
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(function (entries) {
      inView = entries[0].isIntersecting;
      sync();
    }, { rootMargin: '80px' });
    observer.observe(canvas);
  }
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(onResize);
    ro.observe(canvas);
  } else {
    window.addEventListener('resize', onResize);
  }
  if (motion.addEventListener) motion.addEventListener('change', onMotionChange);
  document.addEventListener('visibilitychange', sync);

  resize();
  sync();
}
