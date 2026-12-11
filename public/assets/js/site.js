// Centro Español — site.js: Lenis+MK, Persiana-заголовки, шапка, статус, Rolluik, курсор Palillo, прелоадер, фильм/3D, демо.
import { MK } from '/assets/vendor/motion-kit.js';
const g = window.gsap, ST = window.ScrollTrigger;
const html = document.documentElement, body = document.body;
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MOB = matchMedia('(max-width: 760px)').matches;
const Q = new URLSearchParams(location.search);
const DEMO = Q.has('demo'), FP = Q.get('fp'), PP = Q.get('p');
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const CE = window.CE = window.CE || {};
Object.assign(CE, { RM, MOB, Q });
if (RM) html.classList.add('rm');

/* ── Amsterdam-время и статус ── */
CE.ams = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).map(x => [x.type, x.value]));
  return { wd: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday), m: (+p.hour % 24) * 60 + (+p.minute) };
};
function status() {
  const { wd, m } = CE.ams();
  const open = (wd === 4 && m >= 1020) || ((wd === 5 || wd === 6) && m >= 720);
  $$('[data-status]').forEach(el => {
    let t = {}; try { t = JSON.parse(el.dataset.t); } catch (e) {}
    let s = t.status_fri;
    if (open) s = t.status_open;
    else if (wd === 4 && m < 1020) s = (t.status_today || '').replace('{t}', '17:00');
    else if ((wd === 5 || wd === 6) && m < 720) s = (t.status_today || '').replace('{t}', '12:00');
    el.classList.toggle('is-open', open);
    const b = el.querySelector('b'); if (b && s) b.textContent = s;
  });
  $$('[data-day]').forEach(li => li.classList.toggle('is-today', +li.dataset.day === wd));
  $$('[data-hours] li .d').forEach(d => d.dataset.today = d.closest('[data-hours]').dataset.today);
}
status(); setInterval(status, 60000);

/* ── Persiana ── */
function prep(h) {
  if (h._pp) return; h._pp = 1;
  $$('.ln', h).forEach(ln => { const s = document.createElement('span'); s.className = 'slats'; s.setAttribute('aria-hidden', 'true'); s.innerHTML = '<i></i>'.repeat(6); ln.appendChild(s); });
}
function persiana(h, show = true, instant = false) {
  if (RM || !g || !h) return;
  prep(h); if (h._tl) h._tl.kill();
  const cs = getComputedStyle(h), from = cs.getPropertyValue('--em-from').trim() || '#E3B23C', to = cs.getPropertyValue('--em-to').trim() || '#1E1612';
  const tl = h._tl = g.timeline();
  if (show) {
    $$('.ln', h).forEach((ln, li) => {
      const sl = $$('.slats i', ln), tx = $('.tx', ln), ems = $$('em', ln), at = li * 0.14;
      tl.to(sl, { scaleY: 0, duration: 0.5, ease: 'power3.out', stagger: { each: 0.05, from: 'end' } }, at)
        .fromTo(tx, { y: '0.28em', opacity: 0.35 }, { y: 0, opacity: 1, duration: 0.7, ease: 'power3.out' }, at + 0.05)
        .to(ln, { y: -4, duration: 0.11, ease: 'power1.out', yoyo: true, repeat: 1 }, at + 0.44);
      if (ems.length) tl.fromTo(ems, { clipPath: 'inset(0 100% 0 0)', color: from }, { clipPath: 'inset(0 0% 0 0)', duration: 0.65, ease: 'power2.inOut' }, at + 0.32)
        .to(ems, { color: to, duration: 0.6, ease: 'power1.out' }, at + 0.85);
    });
    if (instant) tl.progress(1);
    h._shown = 1;
  } else {
    h._shown = 0;
    tl.to($$('.slats i', h), { scaleY: 1, duration: instant ? 0 : 0.32, ease: 'power2.in', stagger: instant ? 0 : { each: 0.025, from: 'start' } });
  }
  return tl;
}
CE.persiana = persiana;

/* ── Rolluik: шторка между страницами ── */
const RL = $('.rolluik');
function rolluikIn() {
  let t = null; try { t = sessionStorage.getItem('rl'); sessionStorage.removeItem('rl'); } catch (e) {}
  if (!RL || !g) return false;
  if (t && !RM) { html.classList.add('rl-on'); $('[data-rl-title]').textContent = t; g.set(RL, { yPercent: 0 }); g.to(RL, { yPercent: -101, duration: 0.7, ease: 'power3.inOut', delay: 0.15, onComplete: () => html.classList.remove('rl-on') }); return true; }
  g.set(RL, { yPercent: -101 }); return false;
}
function isInternal(a) {
  const h = a.getAttribute('href'); if (!h || h.startsWith('#') || a.target || a.hasAttribute('download') || /^(tel|mailto|https?:\/\/wa)/.test(h)) return false;
  let u; try { u = new URL(h, location.href); } catch (e) { return false; }
  if (u.origin !== location.origin) return false;
  if (u.pathname === location.pathname) return false;
  return true;
}
function go(href, title) {
  if (RM || !g || !RL) { location.href = href; return; }
  $('[data-rl-title]').textContent = title || 'CASA'; html.classList.add('rl-on');
  try { sessionStorage.setItem('rl', title || 'CASA'); } catch (e) {}
  let done = false; const nav = () => { if (!done) { done = true; location.href = href; } };
  g.timeline().set(RL, { yPercent: -101, y: 0 }).to(RL, { yPercent: 0, duration: 0.45, ease: 'power3.in' })
    .to(RL, { y: -12, duration: 0.09, ease: 'power1.out' }).to(RL, { y: 0, duration: 0.12, ease: 'power1.in', onComplete: nav });
  setTimeout(nav, 1400);
}
document.addEventListener('click', e => {
  const a = e.target.closest('a'); if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
  if (!isInternal(a)) return;
  e.preventDefault(); closeMenu(); go(a.href, a.dataset.rt);
});
addEventListener('pageshow', e => { if (e.persisted && RL && g) { g.set(RL, { yPercent: -101 }); html.classList.remove('rl-on'); } });

/* ── Мобильное меню ── */
const burger = $('.hd-burger'), mnav = $('#mnav');
function closeMenu() { if (!mnav || !mnav.classList.contains('is-open')) return; mnav.classList.remove('is-open'); burger.setAttribute('aria-expanded', 'false'); setTimeout(() => mnav.hidden = true, 560); CE.lenis && CE.lenis.start(); }
if (burger && mnav) {
  burger.addEventListener('click', () => {
    if (mnav.classList.contains('is-open')) return closeMenu();
    mnav.hidden = false; requestAnimationFrame(() => mnav.classList.add('is-open')); burger.setAttribute('aria-expanded', 'true'); CE.lenis && CE.lenis.stop();
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
}

/* ── Курсор Palillo ── */
function cursor() {
  if (RM || !g || !matchMedia('(pointer:fine)').matches) return;
  const P = $('.palillo'), T = $('.pal-t'); if (!P) return;
  html.classList.add('has-pal'); g.set(P, { opacity: 0 }); addEventListener('mousemove', () => g.set(P, { opacity: 1 }), { once: true });
  const x = g.quickTo(P, 'x', { duration: 0.16, ease: 'power3' }), y = g.quickTo(P, 'y', { duration: 0.16, ease: 'power3' });
  addEventListener('mousemove', e => { x(e.clientX); y(e.clientY); }, { passive: true });
  const L = { pinchar: 'pinchar', plus: '+1', llama: '¡llama!', kaart: 'la carta' };
  CE.cursorLabel = k => { if (k && L[k]) { T.textContent = L[k]; P.classList.add('has-t', 'is-big'); } else P.classList.remove('has-t', 'is-big'); };
  document.addEventListener('mouseover', e => {
    const el = e.target.closest('[data-cursor],a,button,select,input[type=radio],label');
    if (!el) { P.classList.remove('is-big', 'has-t'); return; }
    P.classList.add('is-big'); const k = el.dataset && el.dataset.cursor;
    if (k && L[k]) { T.textContent = L[k]; P.classList.add('has-t'); } else P.classList.remove('has-t');
  });
  document.addEventListener('mouseleave', () => g.set(P, { opacity: 0 })); document.addEventListener('mouseenter', () => g.set(P, { opacity: 1 }));
}

/* ── Шапка ── */
function header() {
  const hd = $('[data-hd]'); if (!hd) return; let last = 0;
  const on = y => {
    const max = document.documentElement.scrollHeight - innerHeight;
    hd.style.setProperty('--p', max > 0 ? Math.min(1, y / max) : 0);
    const hide = y > last + 3 && y > 240 && !(mnav && mnav.classList.contains('is-open')) && !body.classList.contains('pg-kaart');
    if (hide) { hd.classList.add('is-hidden'); html.classList.add('hd-gone'); }
    else if (y < last - 3 || y < 240) { hd.classList.remove('is-hidden'); html.classList.remove('hd-gone'); }
    last = y;
  };
  if (CE.lenis) CE.lenis.on('scroll', l => on(l.scroll)); else addEventListener('scroll', () => on(scrollY), { passive: true });
  hd.addEventListener('focusin', () => hd.classList.remove('is-hidden'));
}

/* ── Эффекты секций ── */
function sections() {
  if (!g || !ST) return;
  // Persiana по скроллу
  $$('.ph:not(.ph-manual)').forEach(h => {
    if (RM) return; prep(h);
    ST.create({ trigger: h, start: 'top 92%', onEnter: () => persiana(h, true), onLeaveBack: () => persiana(h, false) });
  });
  // страховка: заголовок в вьюпорте 1.5 с → гарантированно доигран целиком (без «обрезков» при быстром скролле/якоре)
  if (!RM && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      const h = e.target; clearTimeout(h._fb);
      if (!e.isIntersecting) return;
      h._fb = setTimeout(() => {
        if (!h._shown) persiana(h, true, true);
        else if (h._tl && h._tl.progress() < 1) h._tl.progress(1);
      }, 1500);
    }), { threshold: 0.35 });
    $$('.ph:not(.ph-manual)').forEach(h => io.observe(h));
  }
  // недельные шторы
  $$('[data-week]').forEach(w => $$('.day.open .day-sh', w).forEach((d, i) => {
    if (RM) return g.set(d, { yPercent: -86 });
    g.to(d, { yPercent: -86, ease: 'none', scrollTrigger: { trigger: w, start: `top ${82 - i * 7}%`, end: `top ${38 - i * 7}%`, scrub: 0.6 } });
  }));
  // заливка слов
  $$('[data-fill]').forEach(p => {
    const words = p.textContent.trim().split(/\s+/); p.textContent = '';
    words.forEach((w, i) => { const s = document.createElement('span'); s.className = 'w'; s.textContent = w; p.append(s, i < words.length - 1 ? ' ' : ''); });
    const ws = $$('.w', p); if (RM) return ws.forEach(w => w.style.opacity = 1);
    g.to(ws, { opacity: 1, stagger: 0.1, ease: 'none', scrollTrigger: { trigger: p, start: 'top 78%', end: 'bottom 50%', scrub: true } });
  });
  if (RM) return;
  // вход: бегущие строки въезжают с боков, карточки ленты поднимаются
  $$('[data-in]').forEach(el => g.from(el, { xPercent: el.dataset.in === 'left' ? -18 : 18, opacity: 0, duration: 1.2, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 92%' } }));
  const zs = $('.zes'); if (zs) g.from($$('.zcard', zs), { y: 90, opacity: 0, rotate: (i) => (i % 2 ? 3 : -3), duration: 0.9, ease: 'back.out(1.4)', stagger: 0.08, scrollTrigger: { trigger: zs, start: 'top 70%' } });
  // салфетки «падают» на стол, вордмарк футера поднимается из-под шторы
  const naps = $$('.nap'); if (naps.length) g.from(naps, { y: 70, rotate: (i) => [-4, 3, -2, 2][i % 4], opacity: 0, duration: 0.9, ease: 'back.out(1.3)', stagger: 0.1, scrollTrigger: { trigger: '.naps', start: 'top 85%' } });
  $$('.ft-word').forEach(w => g.from(w, { yPercent: 45, ease: 'none', scrollTrigger: { trigger: w, start: 'top bottom', end: 'bottom bottom', scrub: true } }));
  $$('.ft-hours li').forEach((li, i) => g.from(li, { x: -24, opacity: 0, duration: 0.5, delay: i * 0.05, scrollTrigger: { trigger: li.parentElement, start: 'top 92%' } }));
  // окно раскрывается (gasten → praktisch)
  const pr = $('.prak');
  if (pr) g.fromTo(pr, { clipPath: 'inset(7% 6% 0% 6% round 28px)' }, { clipPath: 'inset(0% 0% 0% 0% round 0px)', ease: 'none', scrollTrigger: { trigger: pr, start: 'top bottom', end: 'top 25%', scrub: true } });
  // штора футера опускается ровно до верхнего края вордмарка: в конце скролла «CENTRO ESPAÑOL» виден целиком
  $$('[data-ftshutter]').forEach(s => {
    const mk = s.parentElement, w = $('.ft-word', mk);
    const stop = () => { const pt = parseFloat(getComputedStyle(mk).paddingTop) || 0, wp = w ? parseFloat(getComputedStyle(w).paddingTop) || 0 : 0; return Math.max(0.05, Math.min(0.5, (pt + wp * 0.35) / (mk.offsetHeight || 1))); };
    g.fromTo(s, { scaleY: 0 }, { scaleY: stop, ease: 'none', immediateRender: false, scrollTrigger: { trigger: mk, start: 'top bottom', end: () => 'bottom bottom', scrub: 0.5, invalidateOnRefresh: true } });
  });
  // контакт: ламели справа поднимаются
  const cs = $$('.ct-slats i'); if (cs.length) g.from(cs, { scaleX: 0, duration: 0.9, ease: 'power3.out', stagger: { each: 0.06, from: 'end' }, delay: 0.35 });
  $$('.ct-slats i').forEach((s, i) => g.to(s, { scaleX: 0.25 + ((i * 37) % 10) / 20, ease: 'none', scrollTrigger: { trigger: '.ct-hero', start: 'top top', end: 'bottom top', scrub: true } }));
  // 404: штора приподнимается у курсора
  const sh = $$('[data-e404] i:not(.rl-handle)');
  if (sh.length) addEventListener('mousemove', e => {
    const y = e.clientY / innerHeight;
    sh.forEach((s, i) => { const d = (i + 0.5) / sh.length - y; g.to(s, { scaleY: 1 - 0.7 * Math.exp(-d * d * 90), duration: 0.5, overwrite: true }); });
  });
}

/* ── Прелоадер (честный счёт) ── */
function preloader(fromRolluik) {
  const pre = $('[data-pre]');
  if (!pre) return Promise.resolve();
  const n = $('[data-pre-n]'), slats = $$('.pre-slats i', pre);
  const fast = RM || DEMO || FP != null || PP != null || !g;
  const parts = { fonts: 0, film: 0, draw: 0 };
  document.fonts && document.fonts.ready.then(() => parts.fonts = 1);
  (CE.filmReady || Promise.resolve()).then(() => parts.film = 1);
  let fr = 0; const cnt = () => { if (++fr < 24) requestAnimationFrame(cnt); else parts.draw = 1; }; requestAnimationFrame(cnt);
  const t0 = performance.now(); let shown = 0, skip = false;
  if (!fast) setTimeout(() => { const s = () => skip = true; addEventListener('wheel', s, { once: true, passive: true }); addEventListener('touchstart', s, { once: true, passive: true }); addEventListener('keydown', s, { once: true }); }, 1000);
  return new Promise(res => {
    const tick = () => {
      const el = performance.now() - t0;
      const target = Math.min(1, (parts.fonts * 0.3 + parts.film * 0.5 + parts.draw * 0.2));
      shown += (target - shown) * Math.min(1, 0.12);           // медленный кадр двигает счёт не прыжком
      if (target >= 1 && shown > 0.995) shown = 1;
      if (el > 4000 || skip || fast) shown = 1;
      n.textContent = String(Math.round(shown * 100)).padStart(3, '0');
      slats.forEach((s, i) => s.style.transform = `scaleX(${Math.max(0, Math.min(1, shown * slats.length - (slats.length - 1 - i)))})`);
      if (shown >= 1 && (el > (fromRolluik || fast ? 0 : 700))) {
        if (!g || RM) { pre.remove(); return res(); }
        g.timeline({ onComplete: () => { pre.remove(); } })
          .to(pre, { yPercent: -100, duration: fast ? 0.01 : 0.95, ease: 'power3.inOut' });
        setTimeout(res, fast ? 0 : 380);
        return;
      }
      requestAnimationFrame(tick);
    };
    tick();
  });
}

/* ── Демо и стоп-кадры ── */
const topOf = el => el.getBoundingClientRect().top + scrollY;
function scrollToY(y) { if (CE.lenis) CE.lenis.scrollTo(y, { immediate: true, force: true }); else scrollTo(0, y); }
function stops() {
  const film = $('#film'), mesa = $('#mesa');
  if (FP != null && film) scrollToY(topOf(film) + (+FP) * (film.offsetHeight - innerHeight));
  if (PP != null && mesa) scrollToY(topOf(mesa) + (+PP) * (mesa.offsetHeight - innerHeight));
}
function demo() {
  const len = +(Q.get('len') || 40), film = $('#film'), mesa = $('#mesa');
  const H = document.documentElement.scrollHeight - innerHeight;
  const fEnd = film ? topOf(film) + film.offsetHeight - innerHeight : H * 0.4, mEnd = mesa ? topOf(mesa) + mesa.offsetHeight - innerHeight : H * 0.7;
  const K = [[0, 0], [2.5, 0], [len * 0.48, fEnd], [len * 0.5, fEnd], [len * 0.8, mEnd], [len * 0.82, mEnd], [len, H]];
  const ss = x => { x = Math.max(0, Math.min(1, x)); return x * x * x * (x * (x * 6 - 15) + 10); };
  const t0 = performance.now(); window.__demo = { t: 0, len };
  const f = () => {
    const t = (performance.now() - t0) / 1000; window.__demo.t = t; let y = H;
    for (let i = 0; i < K.length - 1; i++) if (t <= K[i + 1][0]) { const a = K[i], b = K[i + 1]; y = a[1] + (b[1] - a[1]) * ss((t - a[0]) / ((b[0] - a[0]) || 1)); break; }
    scrollToY(y); if (t < len) requestAnimationFrame(f); else window.__demo.done = true;
  };
  f();
}

/* ── Старт ── */
async function start() {
  const fromRolluik = rolluikIn();
  if (g) {
    try { MK.init(); } catch (e) { console.warn('MK', e); }
    CE.lenis = MK.lenis;
  }
  const pre = $('[data-pre]');
  if (pre && CE.lenis) CE.lenis.stop();
  header(); cursor();
  const film = $('[data-film]');
  if (film) {
    try { const m = await import('/assets/js/film.js' + ((window.CE_V || {}).film || '')); m.initFilm(film); } catch (e) { console.warn('film', e); }
  }
  try { sections(); } catch (e) { console.warn('sections', e); }
  await preloader(fromRolluik);
  body.classList.remove('is-locked', 'has-pre'); if (CE.lenis) CE.lenis.start();
  dispatchEvent(new Event('ce:ready'));
  const hero = $('.cap.is-on .ph'); if (hero) persiana(hero, true);
  // 3D — после первой отрисовки копирайта
  const mesaEls = $$('[data-mesa]');
  if (mesaEls.length) {
    const load = () => import('/assets/js/mesa.js' + ((window.CE_V || {}).mesa || '')).then(m => mesaEls.forEach(el => m.initMesa(el, el.dataset.mesa))).catch(e => { console.warn('mesa', e); mesaEls.forEach(el => el.classList.add('no-gl')); });
    if (PP != null || DEMO) await load(); else ('requestIdleCallback' in window ? requestIdleCallback(load, { timeout: 1200 }) : setTimeout(load, 300));
  }
  if (ST) { ST.refresh(); setTimeout(() => ST.refresh(), 600); }
  if (location.hash) { const t = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (t) setTimeout(() => CE.lenis ? CE.lenis.scrollTo(t, { offset: -130, immediate: true }) : t.scrollIntoView(), 120); }
  if (FP != null || PP != null) setTimeout(stops, 250);
  if (DEMO) setTimeout(demo, 400);
}
start();
