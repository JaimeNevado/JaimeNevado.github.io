(() => {
  'use strict';

  const CFG = window.ARBOL || { personas: {} };
  const WORLD_W = 1000, WORLD_H = 940, IMG_H = 906.67;
  const BOX = { x0: 28, x1: 972, y0: 38, y1: 915 }; // lo que ocupa el árbol + la base

  // Posición de cada corazón en la imagen (0–1), sacada del modelo 3D.
  // [centroX, centroY, izquierda, arriba, derecha, abajo]
  const HEARTS = {
    'juan-salvori': [0.4790, 0.1844, 0.3652, 0.0982, 0.5927, 0.3227],
    'belen':        [0.2012, 0.4224, 0.1072, 0.3628, 0.2954, 0.5177],
    'juanma':       [0.4892, 0.4321, 0.3932, 0.3758, 0.5851, 0.5219],
    'carlos':       [0.7646, 0.4268, 0.6705, 0.3671, 0.8585, 0.5219],
    'tomas':        [0.2060, 0.5750, 0.1395, 0.5320, 0.2724, 0.6433],
    'mari':         [0.4892, 0.5750, 0.4188, 0.5320, 0.5596, 0.6435],
    'espe':         [0.7622, 0.5750, 0.6917, 0.5320, 0.8327, 0.6437],
    'jaime':        [0.1422, 0.7235, 0.0816, 0.6838, 0.2029, 0.7869],
    'paola':        [0.2783, 0.7256, 0.2157, 0.6844, 0.3409, 0.7916],
    'aitana':       [0.4790, 0.7273, 0.4144, 0.6860, 0.5435, 0.7934],
    'carlos-nieto': [0.6481, 0.7332, 0.5973, 0.6969, 0.6989, 0.7912],
    'espe-nieta':   [0.7504, 0.7332, 0.6996, 0.6969, 0.8012, 0.7912],
    'julieta':      [0.8542, 0.7288, 0.8035, 0.6925, 0.9051, 0.7867],
  };

  const $ = (s) => document.querySelector(s);
  const view = $('#view'), world = $('#world'), heartsEl = $('#hearts'), tree = $('#tree');
  const modal = $('#modal'), mFrame = $('#mFrame'), mHint = $('#mHint');

  if (CFG.familia) {
    document.title = CFG.familia;
    $('#plaque').textContent = CFG.familia;
  }

  /* ---------- corazones ---------- */
  const hearts = [];
  for (const [id, g] of Object.entries(HEARTS)) {
    const p = CFG.personas[id] || { nombre: id };
    const [cx, cy, x0, y0, x1, y1] = g;
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'heart';
    el.dataset.id = id;
    el.setAttribute('aria-label', 'Ver el vídeo de ' + p.nombre);
    const L = x0 * WORLD_W, T = y0 * IMG_H, W = (x1 - x0) * WORLD_W, H = (y1 - y0) * IMG_H;
    Object.assign(el.style, { left: L + 'px', top: T + 'px', width: W + 'px', height: H + 'px', background: 'none', border: 0, padding: 0, margin: 0 });
    const glow = document.createElement('span');
    glow.className = 'glow';
    glow.style.top = ((cy * IMG_H - T) / H * 100) + '%';
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = p.etiqueta || p.nombre;
    name.style.top = ((cy * IMG_H - T) / H * 100 - 2) + '%';
    el.append(glow, name);
    heartsEl.append(el);
    hearts.push({ id, el, name, glow, w: W, persona: p });
  }

  function fitNames() {
    const c = document.createElement('canvas').getContext('2d');
    c.font = '900 100px Nunito, system-ui, sans-serif';
    for (const h of hearts) {
      const lines = (h.persona.etiqueta || h.persona.nombre).split('\n');
      const widest = Math.max(...lines.map((l) => c.measureText(l).width)) / 100;
      const cap = lines.length > 1 ? 0.205 : 0.235;
      const size = Math.min((h.w * 0.68) / widest, h.w * cap);
      h.name.style.fontSize = size.toFixed(1) + 'px';
    }
  }
  fitNames();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitNames);

  /* ---------- cámara: pan + zoom ---------- */
  const cam = { s: 1, x: 0, y: 0 };
  let vw = 0, vh = 0, insetT = 0, insetB = 0, fitS = 1, minS = 1, maxS = 6;

  function measure() {
    vw = view.clientWidth;
    vh = view.clientHeight;
    insetT = $('#top').getBoundingClientRect().height - 18;
    insetB = vh - $('#controls').getBoundingClientRect().top + 6;
    const availH = Math.max(200, vh - insetT - insetB);
    fitS = Math.min((vw * 0.98) / (BOX.x1 - BOX.x0), (availH * 0.98) / (BOX.y1 - BOX.y0));
    minS = fitS * 0.85;
    // que el corazón más pequeño pueda ocupar ~75% de la pantalla
    maxS = Math.max(fitS * 4, (vw * 0.75) / 102);
  }

  function fitCam() {
    const availH = vh - insetT - insetB;
    return {
      s: fitS,
      x: (vw - (BOX.x0 + BOX.x1) * fitS) / 2,
      y: insetT + (availH - (BOX.y0 + BOX.y1) * fitS) / 2,
    };
  }

  function clampCam(c) {
    const s = Math.min(maxS, Math.max(minS, c.s));
    const w = WORLD_W * s, h = WORLD_H * s;
    const m = 0.28; // cuánto puede salirse el árbol de la pantalla
    let x = c.x, y = c.y;
    if (w <= vw) x = Math.min(Math.max(x, -w * m), vw - w * (1 - m));
    else x = Math.min(Math.max(x, vw - w - vw * m), vw * m);
    if (h <= vh) y = Math.min(Math.max(y, -h * m), vh - h * (1 - m));
    else y = Math.min(Math.max(y, vh - h - vh * m), vh * m);
    return { s, x, y };
  }

  function apply() {
    world.style.transform = `translate3d(${cam.x}px, ${cam.y}px, 0) scale(${cam.s})`;
  }

  // will-change sólo mientras se mueve: luego el navegador vuelve a pintar nítido
  let settleT = 0;
  function moving() {
    world.classList.add('moving');
    clearTimeout(settleT);
    settleT = setTimeout(() => world.classList.remove('moving'), 220);
  }

  let anim = 0;
  function animateTo(target, dur = 450) {
    cancelAnimationFrame(anim);
    const from = { ...cam }, to = clampCam(target), t0 = performance.now();
    const ease = (t) => 1 - Math.pow(1 - t, 3);
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur), e = ease(t);
      // interpolar el zoom en escala logarítmica para que se sienta natural
      const s = from.s * Math.pow(to.s / from.s, e);
      // mantener el punto fijo coherente
      cam.s = s;
      cam.x = from.x + (to.x - from.x) * e;
      cam.y = from.y + (to.y - from.y) * e;
      apply(); moving();
      if (t < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }

  function zoomAt(factor, px, py, animated = true) {
    const s = Math.min(maxS, Math.max(fitS, cam.s * factor));
    const k = s / cam.s;
    const target = { s, x: px - (px - cam.x) * k, y: py - (py - cam.y) * k };
    if (animated) animateTo(target, 380);
    else { Object.assign(cam, clampCam(target)); apply(); moving(); }
  }

  /* ---------- gestos ---------- */
  const pts = new Map();
  let gesture = null, vel = { x: 0, y: 0 }, lastMove = 0, lastTap = { t: 0, x: 0, y: 0 }, inertia = 0;

  view.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { view.setPointerCapture(e.pointerId); } catch (_) {}
    cancelAnimationFrame(anim);
    cancelAnimationFrame(inertia);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) {
      gesture = { type: 'pan', sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false, multi: false };
      vel = { x: 0, y: 0 };
    } else if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      gesture = { type: 'pinch', d: Math.hypot(b.x - a.x, b.y - a.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, moved: true, multi: true };
    }
  });

  view.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p || !gesture) return;
    const px = p.x, py = p.y;
    p.x = e.clientX; p.y = e.clientY;

    if (gesture.type === 'pan' && pts.size === 1) {
      if (!gesture.moved && Math.hypot(e.clientX - gesture.sx, e.clientY - gesture.sy) < 8) return;
      if (!gesture.moved) view.classList.add('dragging');
      gesture.moved = true;
      const dx = e.clientX - px, dy = e.clientY - py;
      const now = performance.now(), dt = Math.max(1, now - lastMove);
      vel = { x: dx / dt, y: dy / dt };
      lastMove = now;
      Object.assign(cam, clampCam({ s: cam.s, x: cam.x + dx, y: cam.y + dy }));
      apply(); moving();
    } else if (pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (gesture.type !== 'pinch') gesture = { type: 'pinch', d, mx, my, moved: true, multi: true };
      const k = d / (gesture.d || d);
      const s = Math.min(maxS * 1.15, Math.max(minS, cam.s * k));
      const kk = s / cam.s;
      const nx = mx - (gesture.mx - cam.x) * kk;
      const ny = my - (gesture.my - cam.y) * kk;
      cam.s = s; cam.x = nx; cam.y = ny;
      Object.assign(cam, clampCam(cam));
      cam.s = s; // dejar que el zoom “rebote” un poco al pasarse
      apply(); moving();
      gesture.d = d; gesture.mx = mx; gesture.my = my;
    }
  });

  function endPointer(e) {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    view.classList.remove('dragging');
    if (!gesture) return;

    if (pts.size === 1 && gesture.type === 'pinch') {
      // se levantó un dedo: seguir arrastrando con el otro
      const [p] = [...pts.values()];
      gesture = { type: 'pan', sx: p.x, sy: p.y, t: performance.now(), moved: true, multi: true };
      return;
    }
    if (pts.size > 0) return;

    const g = gesture;
    gesture = null;

    if (!g.moved && !g.multi && performance.now() - g.t < 600) {
      onTap(e.clientX, e.clientY);
      return;
    }

    // volver a los límites si se pasó con el zoom
    if (cam.s > maxS || cam.s < fitS) {
      const s = Math.min(maxS, Math.max(fitS, cam.s));
      const cx = vw / 2, cy = vh / 2, k = s / cam.s;
      animateTo({ s, x: cx - (cx - cam.x) * k, y: cy - (cy - cam.y) * k }, 300);
      return;
    }

    // inercia al soltar
    if (g.type === 'pan' && performance.now() - lastMove < 80) {
      let vx = vel.x * 16, vy = vel.y * 16;
      const step = () => {
        vx *= 0.92; vy *= 0.92;
        if (Math.abs(vx) < 0.3 && Math.abs(vy) < 0.3) return;
        Object.assign(cam, clampCam({ s: cam.s, x: cam.x + vx, y: cam.y + vy }));
        apply(); moving();
        inertia = requestAnimationFrame(step);
      };
      inertia = requestAnimationFrame(step);
    }
  }
  view.addEventListener('pointerup', endPointer);
  view.addEventListener('pointercancel', endPointer);

  view.addEventListener('wheel', (e) => {
    e.preventDefault();
    const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022));
    zoomAt(f, e.clientX, e.clientY, false);
  }, { passive: false });

  // Safari: evitar el zoom de la página entera
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((t) => document.addEventListener(t, (e) => e.preventDefault()));
  document.addEventListener('dblclick', (e) => e.preventDefault());

  function onTap(x, y) {
    const el = document.elementFromPoint(x, y);
    const btn = el && el.closest('.heart');
    if (btn) {
      const h = hearts.find((h) => h.el === btn);
      if (h) return openHeart(h);
    }
    // doble toque fuera de un corazón: acercar ahí
    const now = performance.now();
    if (now - lastTap.t < 330 && Math.hypot(x - lastTap.x, y - lastTap.y) < 40) {
      lastTap.t = 0;
      if (cam.s >= maxS * 0.98) animateTo(fitCam(), 550);
      else zoomAt(2.2, x, y);
    } else lastTap = { t: now, x, y };
  }

  // Teclado / ratón (accesibilidad): los botones también responden a Enter
  heartsEl.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const btn = e.target.closest('.heart');
    const h = btn && hearts.find((h) => h.el === btn);
    if (h) { e.preventDefault(); openHeart(h); }
  });

  $('#zoomIn').addEventListener('click', () => zoomAt(1.8, vw / 2, insetT + (vh - insetT - insetB) / 2));
  $('#zoomOut').addEventListener('click', () => zoomAt(1 / 1.8, vw / 2, insetT + (vh - insetT - insetB) / 2));
  $('#zoomFit').addEventListener('click', () => animateTo(fitCam(), 550));

  /* ---------- vídeo ---------- */
  function youtubeId(v) {
    if (!v) return '';
    v = String(v).trim();
    const m = v.match(/(?:youtu\.be\/|shorts\/|embed\/|live\/|[?&]v=)([\w-]{11})/);
    if (m) return m[1];
    return /^[\w-]{11}$/.test(v) ? v : '';
  }

  // lo más grande posible: todo menos el botón de cerrar. ratio = ancho / alto
  function frameSize(ratio = 9 / 16) {
    const pad = 10, closeH = 62 + 12 + (mHint.hidden ? 0 : 40);
    const maxW = Math.min(window.innerWidth - pad * 2, ratio > 1 ? 1400 : 560);
    const maxH = window.innerHeight - closeH - pad * 2 - safeInsets();
    let h = Math.max(200, maxH), w = h * ratio;
    if (w > maxW) { w = maxW; h = w / ratio; }
    mFrame.style.setProperty('--vw', Math.floor(w) + 'px');
    mFrame.style.setProperty('--vh', Math.floor(h) + 'px');
  }
  function safeInsets() {
    const cs = getComputedStyle(modal);
    return (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0) - 20;
  }

  /* ---------- foto ampliable con dos dedos ---------- */
  const fotos = {};
  function cargarFoto(src) {
    if (!fotos[src]) { const im = new Image(); im.decoding = 'async'; im.src = src; fotos[src] = im; }
    return fotos[src];
  }
  const pz = { s: 1, x: 0, y: 0, pts: new Map(), last: null, tap: 0, img: null };
  function pzApply(animate) {
    if (!pz.img) return;
    const W = mFrame.clientWidth, H = mFrame.clientHeight;
    pz.s = Math.min(5, Math.max(1, pz.s));
    pz.x = Math.min(0, Math.max(W - W * pz.s, pz.x));
    pz.y = Math.min(0, Math.max(H - H * pz.s, pz.y));
    pz.img.style.transition = animate ? 'transform .3s ease' : 'none';
    pz.img.style.transform = `translate(${pz.x}px, ${pz.y}px) scale(${pz.s})`;
  }
  function pzZoom(f, cx, cy, animate) {
    const r = mFrame.getBoundingClientRect(), px = cx - r.left, py = cy - r.top;
    const s = Math.min(5, Math.max(1, pz.s * f)), k = s / pz.s;
    pz.x = px - (px - pz.x) * k; pz.y = py - (py - pz.y) * k; pz.s = s;
    pzApply(animate);
  }
  mFrame.addEventListener('pointerdown', (e) => {
    if (!pz.img) return;
    try { mFrame.setPointerCapture(e.pointerId); } catch (_) {}
    pz.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pz.last = null;
  });
  mFrame.addEventListener('pointermove', (e) => {
    const p = pz.pts.get(e.pointerId);
    if (!p || !pz.img) return;
    const px = p.x, py = p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pz.pts.size === 1) {
      pz.x += p.x - px; pz.y += p.y - py; pzApply(false);
    } else if (pz.pts.size === 2) {
      const [a, b] = [...pz.pts.values()];
      const d = Math.hypot(b.x - a.x, b.y - a.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (pz.last) {
        pz.x += mx - pz.last.mx; pz.y += my - pz.last.my;
        pzZoom(d / pz.last.d, mx, my, false);
      }
      pz.last = { d, mx, my };
    }
  });
  const pzEnd = (e) => {
    if (!pz.pts.has(e.pointerId)) return;
    pz.pts.delete(e.pointerId);
    pz.last = null;
    if (pz.pts.size === 0 && e.type === 'pointerup') {
      // doble toque: acercar / volver
      const now = performance.now();
      if (now - pz.tap < 320) { pz.tap = 0; if (pz.s > 1.05) { pz.s = 1; pzApply(true); } else pzZoom(2.5, e.clientX, e.clientY, true); }
      else pz.tap = now;
    }
  };
  mFrame.addEventListener('pointerup', pzEnd);
  mFrame.addEventListener('pointercancel', pzEnd);
  mFrame.addEventListener('wheel', (e) => { if (!pz.img) return; e.preventDefault(); pzZoom(Math.exp(-e.deltaY * 0.003), e.clientX, e.clientY, false); }, { passive: false });

  let open = null;
  function openHeart(h) {
    if (open) return;
    h.name.classList.remove('pop'); void h.name.offsetWidth; h.name.classList.add('pop');
    h.glow.classList.remove('go'); void h.glow.offsetWidth; h.glow.classList.add('go');
    if (navigator.vibrate) try { navigator.vibrate(12); } catch (_) {}

    const p = h.persona, id = youtubeId(p.video);
    open = h;
    pz.img = null;
    mFrame.className = 'm-frame';
    mHint.hidden = !p.foto;

    if (p.foto) {
      modal.setAttribute('aria-label', 'Foto de ' + p.nombre);
      const im = cargarFoto(p.foto);
      const img = document.createElement('img');
      img.src = p.foto;
      img.alt = 'Foto de ' + p.nombre;
      img.draggable = false;
      mFrame.classList.add('photo');
      mFrame.replaceChildren(img);
      const ajustar = () => { frameSize(im.naturalWidth / im.naturalHeight || 1.5); pz.s = 1; pz.x = 0; pz.y = 0; pzApply(false); };
      pz.img = img;
      frameSize(im.naturalWidth ? im.naturalWidth / im.naturalHeight : 1.5);
      if (!im.complete) im.addEventListener('load', ajustar, { once: true });
      ajustar();
    } else if (id) {
      modal.setAttribute('aria-label', 'Vídeo de ' + p.nombre);
      frameSize();
      const f = document.createElement('iframe');
      f.src = `https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&rel=0&modestbranding=1`;
      f.title = 'Vídeo de ' + p.nombre;
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      mFrame.replaceChildren(f);
    } else {
      modal.setAttribute('aria-label', p.nombre);
      frameSize();
      mFrame.classList.add('soon');
      const d = document.createElement('div');
      d.className = 'soon-msg';
      d.innerHTML = '<span class="soon-heart"></span><p>Muy pronto habrá aquí un vídeo de <b></b></p>';
      d.querySelector('b').textContent = p.nombre;
      mFrame.replaceChildren(d);
    }

    setTimeout(() => {
      modal.hidden = false;
      modal.classList.remove('closing');
      if (pz.img) { const im = cargarFoto(p.foto); frameSize(im.naturalWidth / im.naturalHeight || 1.5); pzApply(false); }
    }, 160);
    history.pushState({ video: h.id }, '');
  }

  function closeModal() {
    if (!open) return;
    open = null;
    modal.classList.add('closing');
    setTimeout(() => {
      modal.hidden = true;
      modal.classList.remove('closing');
      pz.img = null;
      mFrame.replaceChildren(); // para el vídeo
    }, 220);
  }

  // Cerrar: botón, tocar fuera, tecla Escape o botón “atrás” del móvil
  $('#mClose').addEventListener('click', () => {
    const pushed = history.state && history.state.video;
    closeModal();
    if (pushed) history.back(); // quitar la entrada que añadimos al abrir
  });
  modal.addEventListener('click', (e) => { if (e.target === modal) $('#mClose').click(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) $('#mClose').click(); });
  window.addEventListener('popstate', closeModal);
  window.addEventListener('resize', () => {
    if (!open) return;
    if (pz.img) { const im = cargarFoto(open.persona.foto); frameSize(im.naturalWidth / im.naturalHeight || 1.5); pzApply(false); }
    else frameSize();
  });

  /* ---------- brillos que invitan a tocar ---------- */
  let glowI = 0;
  const order = hearts.map((_, i) => i).sort(() => Math.random() - 0.5);
  setInterval(() => {
    if (open || document.hidden || gesture) return;
    const h = hearts[order[glowI++ % order.length]];
    h.glow.classList.remove('go'); void h.glow.offsetWidth; h.glow.classList.add('go');
  }, 1600);

  /* ---------- inicio ---------- */
  let touched = false;
  view.addEventListener('pointerdown', () => { touched = true; }, { once: true });

  function layout() {
    measure();
    if (!touched) Object.assign(cam, fitCam());
    else Object.assign(cam, clampCam(cam));
    apply();
  }
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', () => setTimeout(layout, 250));
  layout();

  const reveal = () => requestAnimationFrame(() => world.classList.add('ready'));
  if (tree.complete) reveal(); else { tree.addEventListener('load', reveal, { once: true }); setTimeout(reveal, 2500); }

  // cargar la imagen grande (nítida al hacer zoom) cuando ya se ve la pequeña
  const big = new Image();
  big.decoding = 'async';
  big.src = 'img/arbol.webp';
  (big.decode ? big.decode() : new Promise((r) => (big.onload = r))).then(() => { tree.src = big.src; }).catch(() => {})
    .finally(() => { for (const p of Object.values(CFG.personas)) if (p.foto) cargarFoto(p.foto); });
})();
