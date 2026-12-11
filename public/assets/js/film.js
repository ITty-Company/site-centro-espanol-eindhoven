// Фильм «Persiana arriba»: 7 кадров k1–k7 + 6 клипов c1–c6 (скраб по скроллу).
// Нет клипа → ken-burns + crossfade между кадрами. Нет кадра → тёплый градиент-атмосфера. Список того, что есть, — window.FILM (собирает build.py).
const CE = window.CE || {};
const MIN = [1020, 1021, 1050, 1140, 1230, 1320, 1440];             // 17:00 … 00:00
const ATM = [['#4b2a1a', '#c27a3a', '#f2c46a'], ['#3a2218', '#b8652c', '#f6c968'], ['#2e1c16', '#a84a28', '#e3b23c'], ['#2a1612', '#8e3a22', '#e3a23c'],
             ['#1f1616', '#5c2b2a', '#c98a3a'], ['#121628', '#3a1f33', '#8e1b2c'], ['#0d0a0a', '#24140f', '#6b4a22']];
const HOLD = 0.6, NK = 7, UNITS = NK * HOLD + (NK - 1);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ss = x => { x = clamp(x); return x * x * (3 - 2 * x); };

export function initFilm(sec) {
  const F = window.FILM || { k: [], c: [] };
  const mob = matchMedia('(max-width: 760px)').matches, RM = !!CE.RM;
  const cv = sec.querySelector('.film-cv'), ctx = cv.getContext('2d', { alpha: false });
  const caps = [...sec.querySelectorAll('.cap')], clock = sec.querySelector('[data-clock]'), chn = sec.querySelector('[data-chn]');
  const roll = sec.querySelector('.film-roll'); const fcs = [...sec.querySelectorAll('.fc-slats i')], hint = sec.querySelector('.film-hint'), close = [...sec.querySelectorAll('.film-close i')];
  // кадры
  const imgs = Array.from({ length: NK }, (_, i) => {
    const k = F.k && F.k[i]; if (!k) return null;
    const im = new Image(); im.decoding = 'async'; im.src = mob ? k.m : k.d; im._ok = false;
    im.onload = () => { im._ok = true; dirty = true; }; im.onerror = () => { im._ok = false; };
    return im;
  });
  CE.filmReady = new Promise(res => { const f = imgs[0]; if (!f) return res(); if (f.complete && f.naturalWidth) return res(); f.addEventListener('load', res); f.addEventListener('error', res); setTimeout(res, 3500); });
  // клипы — грузятся, когда фильм рядом
  const canH264 = !!document.createElement('video').canPlayType('video/mp4; codecs="avc1.640028"');
  const vids = Array.from({ length: NK - 1 }, (_, i) => (F.c && F.c[i]) ? { src: mob ? F.c[i].m : (canH264 || !F.c[i].webm ? F.c[i].mp4 : F.c[i].webm), el: null, ok: false } : null);
  function loadClip(i) {
    const v = vids[i]; if (!v || v.el) return;
    const el = v.el = document.createElement('video');
    el.muted = true; el.playsInline = true; el.preload = 'auto'; el.setAttribute('muted', ''); el.setAttribute('playsinline', '');
    el.addEventListener('loadeddata', () => { v.ok = true; dirty = true; });
    el.addEventListener('seeked', () => { dirty = true; });
    el.addEventListener('error', () => { v.ok = false; v.bad = true; });
    el.src = v.src; el.load();
  }
  // размер
  let W = 0, H = 0, dpr = 1, p = 0, ps = 0, dirty = true, vis = true, last = performance.now();
  function size() {
    dpr = Math.min(devicePixelRatio || 1, mob ? 1.5 : 1.75);
    W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); dirty = true;
  }
  addEventListener('resize', size); size();
  // рисование
  function cover(src, sw, sh, scale = 1, ox = 0, oy = 0, alpha = 1) {
    if (!sw || !sh) return;
    const cw = cv.width, ch = cv.height, r = Math.max(cw / sw, ch / sh) * scale;
    const dw = sw * r, dh = sh * r;
    ctx.globalAlpha = alpha;
    ctx.drawImage(src, (cw - dw) / 2 + ox * cw, (ch - dh) / 2 + oy * ch, dw, dh);
    ctx.globalAlpha = 1;
  }
  function atmos(i, alpha = 1, t = 0) {
    const [a, b, c] = ATM[i], cw = cv.width, ch = cv.height;
    ctx.globalAlpha = alpha;
    let gr = ctx.createLinearGradient(0, 0, 0, ch); gr.addColorStop(0, a); gr.addColorStop(0.62, b); gr.addColorStop(1, a);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, cw, ch);
    gr = ctx.createRadialGradient(cw * (0.62 - t * 0.1), ch * 0.34, 0, cw * 0.6, ch * 0.36, Math.max(cw, ch) * 0.55);
    gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha * 0.55; ctx.fillStyle = gr; ctx.fillRect(0, 0, cw, ch);
    ctx.globalCompositeOperation = 'source-over';
    if (i < 2) {               // ламели шторы
      const lift = i === 0 ? 0 : 0.5, step = ch / 26;
      ctx.globalAlpha = alpha * 0.5; ctx.fillStyle = '#1b1411';
      for (let y = 0; y < ch * (1 - lift); y += step) ctx.fillRect(0, y, cw, step * 0.82);
    }
    ctx.globalAlpha = 1;
  }
  function frame(i, scale, ox, alpha) {
    const im = imgs[i];
    if (im && im._ok) cover(im, im.naturalWidth, im.naturalHeight, scale, ox, 0, alpha);
    else atmos(i, alpha, scale - 1);
  }
  function seg(p) {
    let u = clamp(p) * UNITS;
    for (let i = 0; i < NK; i++) {
      if (u <= HOLD) return { i, t: 0, hold: true, h: u / HOLD };
      u -= HOLD;
      if (i < NK - 1) { if (u <= 1) return { i, t: u, hold: false }; u -= 1; }
    }
    return { i: NK - 1, t: 0, hold: true, h: 1 };
  }
  function draw(p) {
    const s = seg(p);
    ctx.fillStyle = '#1A1210'; ctx.fillRect(0, 0, cv.width, cv.height);
    if (s.hold) { frame(s.i, 1, 0, 1); return s; }
    const v = vids[s.i];
    if (v && v.ok && v.el && v.el.duration) {
      const target = s.t * (v.el.duration - 0.06);
      if (!v.el.seeking && Math.abs(v.el.currentTime - target) > 1 / 60) { try { v.el.currentTime = target; } catch (e) {} }
      cover(v.el, v.el.videoWidth, v.el.videoHeight);
      return s;
    }
    // ken-burns + crossfade
    const t = s.t, kb = RM ? 0 : 1;
    frame(s.i, 1 + 0.09 * ss(t) * kb, -0.015 * t * kb, 1);
    const a = ss((t - 0.22) / 0.6);
    if (a > 0) frame(s.i + 1, 1.05 - 0.05 * ss(t) * kb, 0.012 * (1 - t) * kb, a);
    return s;
  }
  // главы
  let cur = 0;
  function chapter(i) {
    if (i === cur) return;
    const prev = caps[cur], next = caps[i];
    if (prev) { prev.classList.remove('is-on'); const h = prev.querySelector('.ph'); CE.persiana && CE.persiana(h, false, true); }
    if (next) { next.classList.add('is-on'); const h = next.querySelector('.ph'); CE.persiana && CE.persiana(h, true); }
    cur = i;
  }
  // часы
  function hud(p, s) {
    const m = s.hold ? MIN[s.i] : MIN[s.i] + (MIN[s.i + 1] - MIN[s.i]) * s.t;
    const hh = Math.floor(m / 60) % 24, mm = Math.floor(m % 60);
    const txt = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
    if (clock.textContent !== txt) clock.textContent = txt;
    const ci = s.hold ? s.i : (s.t > 0.5 ? s.i + 1 : s.i);
    chn.textContent = '0' + (ci + 1) + ' / 07';
    fcs.forEach((f, k) => f.classList.toggle('on', k <= ci));
    chapter(ci);
    // ламели заголовка главы доматываются скроллом: к 80 % главы — полностью (не зависят только от времени анимации)
    {
      const u = clamp(p) * UNITS, u0 = ci === 0 ? 0 : (ci - 1) * (HOLD + 1) + HOLD + 0.5;
      const u1 = ci === NK - 1 ? 0.955 * UNITS : ci * (HOLD + 1) + HOLD + 0.5;
      const cp = clamp((u - u0) / Math.max(0.01, u1 - u0)), h = caps[ci] && caps[ci].querySelector('.ph');
      if (h && h._tl && h._shown && cp > 0.05) { const need = clamp(cp / 0.8); if (h._tl.progress() < need) h._tl.progress(need); }
    }
    if (hint) hint.style.opacity = p > 0.02 ? 0 : 1;
    // глава 1 → 2: стальная штора (CSS) накрывает k1 и сматывается вверх, открывая k2
    if (roll) {
      const t = s.i === 0 && !s.hold ? s.t : (s.i === 0 ? 0 : 1);
      const cover = ss(t / 0.2), up = ss((t - 0.24) / 0.62);
      roll.style.opacity = (s.i === 0 && !s.hold ? cover : 0).toFixed(3);
      roll.style.transform = `translateY(${(-up * 100).toFixed(2)}%)`;
      roll.style.backgroundSize = `100% ${(22 - up * 12).toFixed(1)}px`;
    }
    // штора опускается в конце фильма → переход к La Mesa
    const c = clamp((p - 0.955) / 0.045);
    close.forEach((el, k) => { const v = clamp(c * close.length - k * 0.55); el.style.transform = `scaleY(${v})`; });
  }
  // цикл
  new IntersectionObserver(([e]) => { vis = e.isIntersecting; if (vis) vids.forEach((v, i) => v && loadClip(i)); }, { rootMargin: '100% 0px' }).observe(sec);
  function progress() { const r = sec.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - innerHeight)); }
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
    if (!vis) return;
    p = progress();
    const k = RM ? 1 : 1 - Math.exp(-9 * dt);
    const np = ps + (p - ps) * k;
    if (Math.abs(np - ps) > 1e-5 || dirty) { ps = Math.abs(p - np) < 1e-4 ? p : np; const s = draw(ps); hud(ps, s); dirty = false; }
  }
  requestAnimationFrame(loop);
  CE.film = { seg, get p() { return ps; } };
}
