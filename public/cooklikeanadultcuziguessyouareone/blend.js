/* The collage wall. pics: [{id, src, date, name, dx, dy}] newest first. o: {title, tallies:[[name, n]], next:[names], open(id), add(), moved(id, dx, dy)} */
function boardWall(root, pics, o) {
  const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches, safe = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), node = h => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
  const rnd = s => { let a = 7; for (const c of String(s)) a = (a * 31 + c.charCodeAt(0)) % 99991; return (lo, hi) => { a = (a * 9301 + 49297) % 233280; return lo + a / 233280 * (hi - lo); }; };
  const T = ['rgba(178,48,31,.92)', 'rgba(36,66,154,.92)', 'rgba(221,166,42,.95)', 'rgba(29,26,24,.88)'];
  const pol = (p, extra = '', cls = '') => node(`<button type="button" class="pol ${cls}" data-p="${safe(p.id)}" aria-label="${safe(p.name || 'A picture')}, ${safe(p.date)}">${extra}<i><img src="${safe(p.src)}" alt="" draggable="false"></i><em>${safe(p.date)}</em></button>`);
  const tally = n => { let s = '', x = 4; const m = Math.min(n, 20); for (let k = 1; k <= m; k++) { if (k % 5) { s += `<path d="M${x} 3l${k % 2 ? 1 : -1} 24"/>`; x += 10; } else { s += `<path d="M${x - 46} 22L${x} 6"/>`; x += 12; } } return `<svg class="tally" width="${x + 6}" height="30" viewBox="0 0 ${x + 6} 30" aria-label="cooked ${n} times"><g stroke="#2a2622" stroke-width="3.4" stroke-linecap="round" fill="none">${s}</g></svg>`; };
  root.innerHTML = `<div class="wbd"><h1 class="ttl">${safe(o.title)}</h1><svg class="ink" style="left:26px;top:clamp(58px,7.6vw,110px)" width="300" height="20" aria-hidden="true"><path pathLength="1" stroke="#b3281a" d="M4 12q130 9 290 -6"/></svg><p class="mk" style="right:16%;top:22px;--r:3deg">fresh off\nthe stove</p><svg class="ink far" style="right:calc(16% + 118px);top:44px" width="80" height="60" aria-hidden="true"><path pathLength="1" stroke="#b3281a" d="M76 8q-44 -10 -62 38m-10 -16l9 18l17 -10"/></svg><svg class="ink far" style="right:6%;top:26px" width="60" height="60" aria-hidden="true"><path pathLength="1" stroke="#2c6d3b" d="M26 54c-44 -40 0 -66 6 -30c16 -34 50 0 -6 30z"/></svg><div class="railbox"><div class="lane"></div><div class="rail"><nav aria-label="Months">${(o.months || []).map(m => `<button type="button" class="mth" data-m="${m.m}" ${m.on ? 'aria-current="true"' : ''}>${safe(m.name)}<i>${m.n}</i></button>`).join('') || '<span class="mth">Newest</span>'}</nav></div></div><div class="wallarea"></div></div><div class="slot"></div><div class="prn"><button type="button" class="lime" data-addpic>Add a picture</button><u></u></div>`;
  const B = root.querySelector('.wbd'), lane = root.querySelector('.lane'), area = root.querySelector('.wallarea'), W = B.clientWidth, phone = boardWall.phone.matches, pc = W < 520 ? 2 : W < 640 ? 3 : 4, gap = phone ? 16 : 24, w = phone ? Math.floor((W - 28 - gap * (pc - 1)) / pc) : parseFloat(getComputedStyle(root).getPropertyValue('--w')), r = rnd(o.title);
  /* phones: the same pictures in tidy rows that fill the board, newest first. Places picked by hand on a computer are kept for the computer, and a finger on a picture scrolls the page */
  root.classList.toggle('phone', phone); if (phone) { root.style.setProperty('--w', w + 'px'); root.style.setProperty('--cols', pc); root.querySelector('.ttl').after(root.querySelector('.prn')); }
  const tix = []; if (o.tallies?.length) tix.push(`<div class="tick y"><b>Most cooked</b>${o.tallies.slice(0, 4).map(([n, c]) => `<span>${safe(n)}<i>x${c}</i></span>`).join('')}</div>`); if (o.next?.length) tix.push(`<div class="tick"><b>Up next</b>${o.next.slice(0, 4).map(n => `<span>${safe(n)}</span>`).join('')}</div>`);
  let fits = Math.max(2, Math.floor((W - 30) / (w + gap)) - (W > 700 ? tix.length : 0)); if (W > 700 && pics.length > 3) fits = Math.min(fits, Math.ceil(pics.length * .6)); const rank = new Map(pics.map((p, k) => [p.id, k])), rodOf = (p, k) => phone ? k < pc : p.spot ? p.spot === 'rod' : k < fits, hung = pics.filter(rodOf), rest = pics.filter((p, k) => !rodOf(p, k)); root.querySelectorAll('[data-m]').forEach(n => n.onclick = () => o.turn?.(n.dataset.m));
  /* ---- the rail: things hang and swing; a picture can be pulled down onto the board, or pushed up onto the rail ---- */
  const L = { off: 0, v: 0, held: false, items: [], len: 0 }, place = () => { let x = phone ? 14 : 24; L.items.forEach(i => { i.x = x; x += i.h.offsetWidth + gap; }); L.len = x; };
  const hang = (n, first, id) => { const h = node('<div class="hang"></div>'); h.append(n); lane.append(h); const i = { h, id, a: quiet ? 0 : first ? 14 : r(-10, 10), av: 0 }; L.items[first ? 'unshift' : 'push'](i); return i; };
  hung.forEach((p, k) => { hang(pol(p), false, p.id); if (phone) return; if (k === 0 && tix[0]) hang(node(tix[0])); if (k === Math.min(3, hung.length - 1) && k && tix[1]) hang(node(tix[1])); }); if (!hung.length && !phone) tix.forEach(t => hang(node(t))); place(); L.items.forEach(i => i.sx = i.x);
  lane.addEventListener('pointerover', e => { const i = L.items.find(i => i.h.contains(e.target)); if (i && !L.held && !quiet) i.av += Math.max(-2, Math.min(2, (e.movementX || 1) * .12)); });
  lane.addEventListener('wheel', e => { if (L.len <= W || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; e.preventDefault(); L.off -= e.deltaX; }, { passive: false });
  const tick = () => { if (!lane.isConnected) return; L.off = Math.max(Math.min(0, W - L.len), Math.min(0, L.off)); for (const i of L.items) { i.av += -i.a * .035; i.av *= .955; i.a = Math.max(-42, Math.min(42, i.a + i.av)); i.sx = (i.sx ?? i.x) + (i.x - (i.sx ?? i.x)) * .14; i.h.style.transform = `translateX(${i.sx + L.off}px) rotate(${i.a}deg)`; } requestAnimationFrame(tick); }; tick();
  /* ---- the board: taped pictures and notes, moved by hand ---- */
  const notes = (o.tallies || []).slice(0, 4).map(([n, c], k) => ({ note: `${safe(n)}${tally(c)}`, c: ['', 'l', 'p', 'b'][k], id: 'note' + n })), cards = []; const every = 3; let q = 0; rest.forEach((p, k) => { if (k % every === 1 && notes[q]) cards.push(notes[q++]); cards.push(p); }); while (q < notes.length) cards.push(notes[q++]);
  const cw0 = w * 1.24, cols = phone ? pc : Math.max(2, Math.floor((W - 16) / cw0)), cw = (W - 16) / cols, ch = w * 1.5, grid = cards.filter(c => c.bx == null); if (!phone) area.style.height = Math.max(0, Math.ceil(grid.length / cols)) * ch + 30 + 'px';
  const grow = () => { if (phone) return; let b = 0; for (const c of area.children) b = Math.max(b, c.offsetTop + c.offsetHeight); if (b + 40 > area.offsetHeight) area.style.height = b + 40 + 'px'; };
  if (phone) {
    const slip = tix.length ? node(`<div class="slips">${tix.join('')}</div>`) : null, show = (n, k) => { area.append(n); if (!quiet) n.animate([{ scale: 1.25, opacity: 0 }, { scale: .97, opacity: 1, offset: .75 }, { scale: 1 }], { duration: 340, delay: 160 + Math.min(k, 8) * 45, fill: 'backwards', easing: 'ease-out' }); };
    rest.forEach((p, k) => { if (slip && k === pc) show(slip, k); const s = rnd(p.id), n = pol(p, `<span class="tape" style="--t:${T[k % 4]};--tr:${s(-7, 7)}deg"></span>`); n.style.rotate = s(-2.6, 2.6) + 'deg'; show(n, k); }); if (slip && !slip.isConnected) show(slip, 0);
  } else cards.forEach((c, k) => {
    const g = grid.indexOf(c), s = rnd(c.id), x = 8 + (g % cols) * cw + (cw - w) / 2, y = 24 + Math.floor(g / cols) * ch, n = c.note ? node(`<div class="post ${c.c}">${c.note}</div>`) : pol(c, `<span class="tape" style="--t:${T[k % 4]};--tr:${s(-8, 8)}deg"></span>`);
    const X = x + s(-11, 11), Y = y + s(-8, 8); if (c.bx != null) { n.style.left = Math.max(-w * .3, Math.min(W - w * .7, c.bx * W)) + 'px'; n.style.top = Math.max(-8, c.by * w) + 'px'; } else { n.style.left = X + (c.dx || 0) * w + 'px'; n.style.top = Y + (c.dy || 0) * w + 'px'; } n.style.rotate = s(-6, 6) + 'deg'; area.append(n); if (!quiet) n.animate([{ scale: 1.6, opacity: 0 }, { scale: .96, opacity: 1, offset: .75 }, { scale: 1 }], { duration: 360, delay: 200 + Math.min(k, 14) * 50, fill: 'backwards', easing: 'ease-out' });
  });
  grow();
  const keep = (id, x) => o.moved?.(id, Object.assign({ dx: null, dy: null, bx: null, by: null }, x));
  const toRod = (n, cx) => {                                 // hangs it on the rail, in date order, sliding in from where it was let go
    n.querySelector('.tape')?.remove(); n.removeAttribute('style'); n._far = 99; const h = node('<div class="hang"></div>'); h.append(n); lane.append(h); const id = n.dataset.p, i = { h, id, a: quiet ? 0 : 18, av: quiet ? 0 : 2 };
    let at = L.items.findIndex(z => z.id != null && rank.get(z.id) > rank.get(id)); if (at < 0) at = L.items.length; L.items.splice(at, 0, i); place(); i.sx = cx - lane.getBoundingClientRect().left - L.off - w / 2; L.items.forEach(z => { if (z !== i) z.av += quiet ? 0 : 1.4; }); keep(id, { spot: 'rod' });
  };
  const toBoard = (n) => { const id = n.dataset.p; if (!n.querySelector('.tape')) n.insertAdjacentHTML('afterbegin', `<span class="tape" style="--t:${T[(rank.get(id) || 0) % 4]};--tr:${r(-8, 8)}deg"></span>`); n.style.rotate = r(-6, 6) + 'deg'; area.append(n); grow(); keep(id, { spot: 'board', bx: +(n.offsetLeft / W).toFixed(4), by: +(n.offsetTop / w).toFixed(3) }); };
  B.addEventListener('pointerdown', e => {                   // drag anything: rail to board, board to rail, or around the board
    if (e.button || phone) return; const n = e.target.closest('.lane .pol, .wallarea .pol, .wallarea .post'); if (!n) return;
    const onRod = !!n.closest('.lane'), isPic = n.classList.contains('pol'), sx = e.clientX, sy = e.clientY; let far = 0, l = n.offsetLeft, t = n.offsetTop, top0 = -8, lifted = !onRod, i = null;
    if (onRod) i = L.items.find(z => z.h.contains(n)); else if (isPic) top0 = lane.getBoundingClientRect().top - area.getBoundingClientRect().top;
    const over = m => isPic && m.clientY < area.getBoundingClientRect().top;
    const mv = m => {
      const dx = m.clientX - sx, dy = m.clientY - sy; far = Math.max(far, Math.hypot(dx, dy)); if (far < 6) return; m.preventDefault();
      if (!lifted) { lifted = true; const q = n.getBoundingClientRect(), a = area.getBoundingClientRect(); L.items = L.items.filter(z => z !== i); i?.h.remove(); place(); L.items.forEach(z => z.av += quiet ? 0 : 1.2); area.append(n); n.style.rotate = '0deg'; l = q.left - a.left; t = q.top - a.top; top0 = lane.getBoundingClientRect().top - a.top; }
      n.style.left = Math.max(-w * .3, Math.min(W - w * .7, l + dx)) + 'px'; n.style.top = Math.max(top0, t + dy) + 'px'; n.style.zIndex = 8; n.style.scale = 1.05; n.classList.toggle('torod', over(m));
    };
    const up = m => {
      removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); n._far = far; if (!lifted || far < 6) return;
      n.style.scale = ''; n.style.zIndex = ''; n.classList.remove('torod');
      if (over(m)) return toRod(n, m.clientX);
      if (!isPic) { n.style.top = Math.max(-8, n.offsetTop) + 'px'; return; }
      if (onRod) return toBoard(n);
      n.style.top = Math.max(-8, n.offsetTop) + 'px'; area.append(n); grow(); keep(n.dataset.p, { bx: +(n.offsetLeft / W).toFixed(4), by: +(n.offsetTop / w).toFixed(3) });
    };
    addEventListener('pointermove', mv, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
  B.addEventListener('click', e => { const n = e.target.closest('.pol'); if (n && B.contains(n) && (n._far || 0) < 6) o.open?.(n.dataset.p, n); });
  if (!pics.length) area.append(node('<p class="none">Nothing up here yet. Cook something, take a picture and it prints out down there.</p>'));
  const P = root.querySelector('.prn'); root.querySelector('[data-addpic]').onclick = () => { if (!P.classList.contains('busy')) o.add?.(); };
  return { print(p, done) {                              // comes out of the printer, develops, then runs onto the rail
    if (quiet) { done?.(); return; }
    if (phone) { const i = L.items.find(z => z.id === p.id); scrollTo({ top: 0, behavior: 'smooth' }); if (!i) return done?.(); P.classList.add('busy'); const q = i.h.firstChild, f = P.getBoundingClientRect(), t = i.h.getBoundingClientRect(); q.classList.add('dev'); q.animate([{ transform: `translate(${f.left + 14 - t.left}px,${f.top - t.top}px) scale(.35)`, opacity: 0 }, { transform: `translate(${f.left + 14 - t.left}px,${f.top + 24 - t.top}px) scale(.5)`, opacity: 1, offset: .35 }, { transform: 'none' }], { duration: 1200, easing: 'cubic-bezier(.3,.9,.3,1)' }).onfinish = () => { P.classList.remove('busy'); L.items.forEach(z => z.av += 2); done?.(); }; return; }
    P.classList.add('busy'); area.querySelector('.none')?.remove(); scrollTo({ top: 0, behavior: 'smooth' }); const s = root.querySelector('.slot'), n = pol(p, '', 'dev'); s.append(n); n.offsetTop; n.style.bottom = '-6px';
    setTimeout(() => { if (!s.isConnected) return; const f = n.getBoundingClientRect(), q = pol(p, '', 'dev'), i = hang(q, true); n.remove(); L.off = 0; L.items.forEach(z => { if (z !== i) z.av += 2.4; }); place(); i.sx = i.x; const t = lane.getBoundingClientRect(); q.animate([{ transform: `translate(${f.left - t.left - i.x}px,${f.top - t.top}px) rotate(12deg)` }, { transform: 'none' }], { duration: 760, easing: 'cubic-bezier(.3,.9,.3,1)' }); P.classList.remove('busy'); done?.(); }, 1900);
  }, take(n) { const h = n.closest('.hang'), z = h || n; z.style.zIndex = 40; z.animate([{ translate: '0 0' }, { translate: '30px 110vh', rotate: '50deg' }], { duration: quiet ? 1 : 700, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' }).onfinish = () => { L.items = L.items.filter(i => i.h !== h); z.remove(); place(); }; } };
}
boardWall.phone = matchMedia('(max-width:760px)');
