// Карта: Flip-фильтр, корзина «Jouw tafel» (localStorage, try/catch) → текст заказа → bel / WhatsApp / kopieer. Контакт: форма брони.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const CE = window.CE || {}, g = window.gsap, WA = window.CART_WA || '31402521708';
const KEY = 'ce_tafel_v1';
const store = {
  get() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } },
  set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* приватный режим: корзина живёт до перезагрузки */ } },
};
const ams = () => (CE.ams ? CE.ams() : { wd: (new Date().getDay() + 6) % 7, m: new Date().getHours() * 60 + new Date().getMinutes() });

/* ── дни и время: только vr 17–24, za/zo 12–24 ── */
function fillDays(sel, T) {
  const now = new Date(), { wd, m } = ams(), out = [];
  for (let d = 0; d < 16 && out.length < 6; d++) {
    const dt = new Date(now); dt.setDate(now.getDate() + d); const w = (wd + d) % 7;
    if (w < 4) continue;
    if (d === 0 && m > 23 * 60) continue;
    const v = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    out.push({ v, w, today: d === 0, label: `${T.days_l[w]} ${dt.getDate()}-${dt.getMonth() + 1}` });
  }
  out.forEach(o => { const op = document.createElement('option'); op.value = o.v; op.textContent = o.label; op.dataset.w = o.w; if (o.today) op.dataset.today = '1'; sel.append(op); });
}
function fillTimes(daySel, timeSel, T) {
  const op = daySel.selectedOptions[0], keep = timeSel.value;
  timeSel.length = 1;
  if (!op || !op.value) return;
  const w = +op.dataset.w, start = w === 4 ? 17 * 60 : 12 * 60, { m } = ams();
  for (let t = start; t <= 23 * 60; t += 30) {
    if (op.dataset.today && t < m + 30) continue;
    const s = `${String(t / 60 | 0).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
    const o = document.createElement('option'); o.value = o.textContent = s; timeSel.append(o);
  }
  if ([...timeSel.options].some(o => o.value === keep)) timeSel.value = keep;
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e2) {} ta.remove(); return ok;
  }
}
function flash(btn, txt) { const o = btn.textContent; btn.textContent = txt; setTimeout(() => btn.textContent = o, 1800); }
function invalid(el, on) { if (on) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); }

/* ── КАРТА ── */
function kaart() {
  const T = window.CART_T; const form = $('[data-form]'); if (!T || !form) return;
  let S = store.get(); S.items = S.items || {}; S.form = S.form || {};
  const list = $('[data-list]'), empty = $('[data-empty]'), err = $('[data-err]'), fab = $('[data-fab]'), cnt = $('[data-count-cart]');
  const days = $('[data-days]', form), times = $('[data-times]', form);
  fillDays(days, T);
  // восстановить форму
  ['n', 'naam', 'opm'].forEach(k => { if (S.form[k] != null) form.elements[k].value = S.form[k]; });
  if (S.form.mode) { const r = form.querySelector(`input[name=mode][value=${S.form.mode}]`); if (r) r.checked = true; }
  if (S.form.dag && [...days.options].some(o => o.value === S.form.dag)) days.value = S.form.dag;
  fillTimes(days, times, T); if (S.form.tijd) { times.value = S.form.tijd; if (times.value !== S.form.tijd) times.value = ''; }
  const save = () => { S.form = { n: form.elements.n.value, naam: form.elements.naam.value, opm: form.elements.opm.value, mode: form.elements.mode.value, dag: days.value, tijd: times.value }; store.set(S); };
  form.addEventListener('input', save); form.addEventListener('change', e => { if (e.target === days) fillTimes(days, times, T); save(); });

  const cards = $$('.dish');
  function render() {
    const ids = Object.keys(S.items).filter(id => S.items[id].q > 0);
    empty.hidden = ids.length > 0; list.innerHTML = '';
    let total = 0;
    ids.forEach(id => {
      const it = S.items[id]; total += it.q;
      const li = document.createElement('li');
      li.innerHTML = `<b></b><span class="qty"><button type="button" aria-label="−">−</button><b>${it.q}</b><button type="button" aria-label="+">+</button></span><input type="text" maxlength="80">`;
      li.querySelector('b').textContent = it.name;
      const inp = li.querySelector('input'); inp.placeholder = T.note_ph; inp.value = it.note || ''; inp.setAttribute('aria-label', T.note_ph + ' — ' + it.name);
      inp.addEventListener('input', () => { it.note = inp.value; store.set(S); });
      const [dec, inc] = li.querySelectorAll('.qty button');
      dec.addEventListener('click', () => setQ(id, it.q - 1, it.name)); inc.addEventListener('click', () => setQ(id, it.q + 1, it.name));
      list.append(li);
    });
    cards.forEach(c => { const it = S.items[c.dataset.id], q = it ? it.q : 0; c.classList.toggle('is-in', q > 0); $('[data-add]', c).hidden = q > 0; $('.qty', c).hidden = q === 0; $('[data-q]', c).textContent = q; });
    if (cnt) cnt.textContent = total;
  }
  function setQ(id, q, name) {
    q = Math.max(0, Math.min(99, q));
    if (q === 0) delete S.items[id]; else S.items[id] = { ...(S.items[id] || {}), q, name };
    store.set(S); render(); err.textContent = '';
  }
  cards.forEach(c => {
    const id = c.dataset.id, name = c.dataset.name;
    $('[data-add]', c).addEventListener('click', e => {
      setQ(id, 1, name);
      if (g && !CE.RM) { const r = e.target.getBoundingClientRect(), dot = document.createElement('i'); dot.style.cssText = `position:fixed;left:${r.left + r.width / 2}px;top:${r.top}px;width:14px;height:14px;border-radius:50%;background:#4B5628;z-index:999;pointer-events:none`;
        document.body.append(dot); const tgt = (matchMedia('(max-width:980px)').matches ? fab : $('.cart-h')).getBoundingClientRect();
        g.to(dot, { left: tgt.left + 40, top: tgt.top + 20, duration: .6, ease: 'power2.in', onComplete: () => dot.remove() }); }
    });
    $('[data-inc]', c).addEventListener('click', () => setQ(id, (S.items[id]?.q || 0) + 1, name));
    $('[data-dec]', c).addEventListener('click', () => setQ(id, (S.items[id]?.q || 0) - 1, name));
  });
  $('[data-clear]').addEventListener('click', () => { S.items = {}; store.set(S); render(); });
  if (fab && 'IntersectionObserver' in window) { const seen = new Set(); const io = new IntersectionObserver(es => { es.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)); fab.style.display = seen.size ? 'none' : ''; }); [$('#tafel'), $('.ft')].forEach(el => el && io.observe(el)); }
  if (fab) fab.addEventListener('click', () => { const t = $('#tafel'); CE.lenis ? CE.lenis.scrollTo(t, { offset: -80 }) : t.scrollIntoView({ behavior: 'smooth' }); });

  function message(strict) {
    const ids = Object.keys(S.items).filter(id => S.items[id].q > 0);
    invalid(form.elements.naam, false); invalid(days, false); invalid(times, false);
    if (strict) {
      if (!ids.length) { err.textContent = T.err_empty; return null; }
      if (!form.elements.naam.value.trim()) { invalid(form.elements.naam, true); err.textContent = T.err_name; form.elements.naam.focus(); return null; }
      if (!days.value || !times.value) { invalid(days, !days.value); invalid(times, !times.value); err.textContent = T.err_day; (days.value ? times : days).focus(); return null; }
    }
    err.textContent = '';
    const lijst = ids.map(id => `${S.items[id].q}× ${S.items[id].name}${S.items[id].note ? ' (' + S.items[id].note + ')' : ''}`).join(', ');
    return T.msg.replace('{dag}', days.selectedOptions[0]?.textContent || '').replace('{tijd}', times.value).replace('{n}', form.elements.n.value || '2')
      .replace('{mode}', form.elements.mode.value === 'away' ? T.away : T.here).replace('{lijst}', lijst).replace('{naam}', form.elements.naam.value.trim()).replace('{opm}', form.elements.opm.value.trim() || '—');
  }
  $('[data-wa]', form).addEventListener('click', () => { const m = message(true); if (m) window.open(`https://wa.me/${WA}?text=${encodeURIComponent(m)}`, '_blank', 'noopener'); });
  $('[data-copy]', form).addEventListener('click', async e => { const btn = e.currentTarget, m = message(true); if (m && await copy(m)) flash(btn, T.copied); });
  render();

  // неполный ряд: последняя карточка категории растягивается до конца ряда — без «сирот»
  const grid = $('[data-dishes]');
  function orphans() {
    if (!grid) return;
    const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
    let grp = [];
    const flush = () => { const r = grp.length % cols; if (cols > 1 && r) { const l = grp[grp.length - 1]; l.style.gridColumn = `span ${cols - r + 1}`; l.classList.add('is-wide'); } grp = []; };
    [...grid.children].forEach(el => {
      if (el.classList.contains('dish')) { el.style.gridColumn = ''; el.classList.remove('is-wide'); if (el.style.display !== 'none') grp.push(el); }
      else if (el.classList.contains('cat-h')) flush();
    });
    flush();
  }
  orphans(); let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(orphans, 120); });
  document.fonts && document.fonts.ready.then(orphans);

  // Flip-фильтр
  const chips = $$('.chip'), heads = $$('.cat-h');
  function filter(f) {
    chips.forEach(c => c.classList.toggle('is-on', c.dataset.f === f));
    const all = [...cards, ...heads], Flip = window.Flip;
    const state = Flip && !CE.RM ? Flip.getState(all) : null;
    all.forEach(el => el.style.display = (f === 'all' || el.dataset.cat === f) ? '' : 'none');
    orphans();
    if (state) Flip.from(state, { duration: .55, ease: 'power2.inOut', scale: true, absolute: false, onEnter: els => g.fromTo(els, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: .45 }), onLeave: els => g.to(els, { opacity: 0, duration: .2 }) });
    window.ScrollTrigger && setTimeout(() => window.ScrollTrigger.refresh(), 600);
  }
  chips.forEach(c => c.addEventListener('click', () => { filter(c.dataset.f); const d = $('[data-dishes]'); const y = d.getBoundingClientRect().top + scrollY - 140; if (scrollY > y) (CE.lenis ? CE.lenis.scrollTo(y) : scrollTo(0, y)); }));
  // клик по 3D-части или якорь — показать всё
  addEventListener('hashchange', () => filter('all'));
}

/* ── КОНТАКТ: бронь ── */
function reserve() {
  const T = window.RES_T, form = $('[data-res]'); if (!T || !form) return;
  const days = $('[data-days]', form), times = $('[data-times]', form), err = $('[data-err]', form);
  fillDays(days, T); fillTimes(days, times, T);
  days.addEventListener('change', () => fillTimes(days, times, T));
  function message() {
    invalid(form.elements.naam, false); invalid(days, false); invalid(times, false);
    if (!form.elements.naam.value.trim()) { invalid(form.elements.naam, true); err.textContent = T.err_name; form.elements.naam.focus(); return null; }
    if (!days.value || !times.value) { invalid(days, !days.value); invalid(times, !times.value); err.textContent = T.err_day; return null; }
    err.textContent = '';
    return T.res_msg.replace('{dag}', days.selectedOptions[0].textContent).replace('{tijd}', times.value).replace('{n}', form.elements.n.value || '2')
      .replace('{naam}', form.elements.naam.value.trim()).replace('{opm}', form.elements.opm.value.trim() || '—');
  }
  $('[data-wa]', form).addEventListener('click', () => { const m = message(); if (m) window.open(`https://wa.me/${WA}?text=${encodeURIComponent(m)}`, '_blank', 'noopener'); });
  $('[data-copy]', form).addEventListener('click', async e => { const btn = e.currentTarget, m = message(); if (m && await copy(m)) flash(btn, T.copied); });
}

kaart(); reserve();
