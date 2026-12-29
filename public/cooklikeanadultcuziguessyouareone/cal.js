/* The cookbook's own calendar for every date box: the box still holds the date, this only picks it */
(() => {
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  const pad = n => String(n).padStart(2, '0');
  const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => isoOf(new Date());
  const ICON = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8 14h2M14 14h2M8 17.5h2" stroke-width="2.6"/></svg>';
  let pop = null, box = null, shown = null;

  function enhance(inp) {
    if (inp.dataset.cal) return; inp.dataset.cal = '1';
    const wrap = document.createElement('span'); wrap.className = 'datebox';
    inp.parentNode.insertBefore(wrap, inp); wrap.appendChild(inp);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'calbtn'; b.setAttribute('aria-label', 'Pick a date'); b.innerHTML = ICON;
    wrap.appendChild(b);
  }
  const scan = root => (root.querySelectorAll ? root.querySelectorAll('input[type=date]') : []).forEach(enhance);
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) { if (n.matches?.('input[type=date]')) enhance(n); else scan(n); } }))).observe(document.body, { childList: true, subtree: true });
  scan(document);

  function close() { pop?.remove(); pop = null; box = null; }
  function draw() {
    const y = shown.getFullYear(), m = shown.getMonth(), first = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
    const v = box.value, t = today(), lo = box.min || '', hi = box.max || '';
    let cells = '';
    for (let i = 0; i < first; i++) cells += '<i></i>';
    for (let d = 1; d <= n; d++) {
      const iso = `${y}-${pad(m + 1)}-${pad(d)}`, off = (lo && iso < lo) || (hi && iso > hi);
      cells += `<button type="button" data-d="${iso}" class="${iso === v ? 'on' : ''} ${iso === t ? 'now' : ''}" ${off ? 'disabled' : ''} aria-label="${d} ${MONTHS[m]} ${y}">${d}</button>`;
    }
    pop.innerHTML = `<div class="calhead"><button type="button" data-step="-1" aria-label="Previous month">&#8249;</button><b>${MONTHS[m]} <span>${y}</span></b><button type="button" data-step="1" aria-label="Next month">&#8250;</button></div>
      <div class="calweek">${DAYS.map(d => `<span>${d}</span>`).join('')}</div><div class="caldays">${cells}</div>
      <div class="calfoot"><button type="button" data-clear class="line">Clear</button><button type="button" data-today class="lime" ${(lo && t < lo) || (hi && t > hi) ? 'disabled' : ''}>Today</button></div>`;
  }
  function place(btn) {
    const r = btn.closest('.datebox').getBoundingClientRect(), w = Math.min(312, innerWidth - 16);
    pop.style.width = w + 'px';
    pop.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
    const h = pop.offsetHeight, below = r.bottom + 8;
    pop.style.top = (below + h < innerHeight - 8 ? below : Math.max(8, r.top - h - 8)) + 'px';
  }
  function open(btn) {
    const inp = btn.closest('.datebox').querySelector('input[type=date]');
    if (box === inp) return close();
    close(); box = inp;
    const v = /^\d{4}-\d\d-\d\d$/.test(inp.value) ? inp.value : (inp.min && today() < inp.min ? inp.min : today());
    shown = new Date(+v.slice(0, 4), +v.slice(5, 7) - 1, 1);
    pop = document.createElement('div'); pop.className = 'cal'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Pick a date');
    document.body.appendChild(pop); draw(); place(btn);
    (pop.querySelector('.on') || pop.querySelector('.now') || pop.querySelector('.caldays button:not([disabled])'))?.focus({ preventScroll: true });
  }
  function set(v) {
    const inp = box; inp.value = v; close();
    inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
    inp.closest('.datebox').querySelector('.calbtn').focus({ preventScroll: true });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('.calbtn'); if (b) { e.preventDefault(); return open(b); }
    if (!pop) return;
    if (!pop.contains(e.target)) return close();
    const t = e.target.closest('button'); if (!t || t.disabled) return;
    if (t.dataset.step) { shown = new Date(shown.getFullYear(), shown.getMonth() + +t.dataset.step, 1); draw(); }
    else if (t.dataset.d) set(t.dataset.d);
    else if ('today' in t.dataset) set(today());
    else if ('clear' in t.dataset) set('');
  });
  document.addEventListener('keydown', e => {
    if (!pop) return;
    if (e.key === 'Escape') { const b = box.closest('.datebox').querySelector('.calbtn'); close(); b.focus(); return; }
    const f = document.activeElement; if (!f?.dataset?.d) return;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (!step) return;
    e.preventDefault(); const d = new Date(+f.dataset.d.slice(0, 4), +f.dataset.d.slice(5, 7) - 1, +f.dataset.d.slice(8) + step);
    if (d.getMonth() !== shown.getMonth()) { shown = new Date(d.getFullYear(), d.getMonth(), 1); draw(); }
    pop.querySelector(`[data-d="${isoOf(d)}"]`)?.focus();
  });
  addEventListener('resize', close);
  document.addEventListener('scroll', e => { if (pop && !pop.contains(e.target)) close(); }, true);
})();

/* the note on what the site is: folded into an i until it is tapped, then open for 5 seconds */
(() => {
  const a = document.getElementById('about'); if (!a) return;
  const i = a.querySelector('.abouti'), x = a.querySelector('.aboutx'); let t = 0;
  const shut = () => { clearTimeout(t); a.classList.remove('open'); i.setAttribute('aria-expanded', 'false'); };
  const show = () => { clearTimeout(t); a.classList.add('open'); i.setAttribute('aria-expanded', 'true'); t = setTimeout(shut, 5000); };
  i.addEventListener('click', () => a.classList.contains('open') ? shut() : show()); x.addEventListener('click', () => { shut(); i.focus({ preventScroll: true }); });
  shut();
})();
