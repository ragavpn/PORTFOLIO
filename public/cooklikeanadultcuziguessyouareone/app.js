{
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (a, x, b) => Math.max(a, Math.min(b, x));

/* ================= what is remembered =================
   One small document per thing, so that two devices never overwrite each other:
   p-<ingredient>  {have, exp}       m-<recipe>  {star, tried, want}
   i-<ingredient>  {n, c} (own ones) r-<recipe>  an own recipe
   c-now           {m} the one running conversation, spoken and typed alike */
const KEY = 'belt-and-bowl';
let docs = {};
try { docs = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
let coll = null, waiting = {}, chain = {};
const get = id => docs[id];
const ofKind = k => Object.keys(docs).filter(i => i.startsWith(k + '-')).map(i => [i.slice(2), docs[i]]);
function mirror() { try { localStorage.setItem(KEY, JSON.stringify(docs)); } catch {} }
function put(id, val) {
  if (val === null) delete docs[id]; else docs[id] = val;
  mirror(); waiting[id] = val; push(id);
}
function push(id) {
  if (!coll) return;
  chain[id] = (chain[id] || Promise.resolve()).then(async () => {
    if (!(id in waiting)) return;
    const v = waiting[id];
    try {
      if (v === null) await coll.doc(id).delete(); else await coll.doc(id).set(v);
      if (waiting[id] === v) delete waiting[id];
    } catch (e) { toast('That is saved in this browser only for now'); }
  });
}
async function connect() {
  if (!window.claude?.use) return;
  const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
  const uid = db && user && await user.id();
  if (!uid) return;
  coll = db.collection('data/users/' + uid);
  Object.keys(waiting).forEach(push);
  let first = true;
  coll.onSnapshot(snap => {
    if (snap.metadata?.fromCache) return;
    const next = {};
    snap.docs.forEach(d => { next[d.id] = d.data(); });
    for (const id in waiting) { if (waiting[id] === null) delete next[id]; else next[id] = waiting[id]; }
    const same = JSON.stringify(sorted(next)) === JSON.stringify(sorted(docs));
    docs = next; mirror(); if (!abort) loadTalk();
    if (!same || first) { first = false; if (!same) refresh(); }
  }, () => {});
}
const sorted = o => Object.keys(o).sort().map(k => [k, Object.keys(o[k]).sort().map(j => [j, o[k][j]])]);

/* ================= ingredients ================= */
const FRESH = ['veg', 'fruit', 'herb', 'dairy', 'meat'];
const AISLE = Object.fromEntries(AISLES);
const wordIn = (w, t) => new RegExp('(^|[^a-z])' + w + '(s|es)?($|[^a-z])').test(t);
const aisleFor = n => { const t = n.toLowerCase(); return Object.keys(AISLE_WORDS).find(a => AISLE_WORDS[a].split(',').some(w => wordIn(w, t))) || 'other'; };
const slug = s => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'thing';
/* things that recipes ask for are known to the pantry before anyone buys them: id -> [name, aisle] */
let asked = {}, askedN = -1;
function wanted() {
  const rs = ofKind('r'); if (rs.length === askedN) return asked;
  asked = {}; askedN = rs.length;
  for (const [, r] of rs) for (const [i, , n, c] of r.ing || []) if (!(i in INGREDIENTS) && n) asked[i] ||= [n, c];
  return asked;
}
function info(id, name) {
  const k = INGREDIENTS[id];
  if (k) return { id, n: k.n, c: get('i-' + id)?.c || k.c, img: `img/${k.img || id}.webp`, jar: k.jar };
  const d = get('i-' + id), w = wanted()[id], n = d?.n || w?.[0] || name || id.replace(/^x-/, '').replace(/-/g, ' '), c = d?.c || w?.[1] || aisleFor(n);
  return { id, n, c, img: 'img/empty.webp', letter: n[0], jar: FRESH.includes(c) ? null : ['j_any', 116, 150], own: true };
}
const have = id => get('p-' + id)?.have ?? (id in INGREDIENTS && !START_WITHOUT.includes(id));
const got = id => have(id) || (STAND_IN[id] || []).some(have);
const allIds = () => [...Object.keys(INGREDIENTS), ...new Set([...ofKind('i').map(([i]) => i), ...Object.keys(wanted())].filter(i => !(i in INGREDIENTS)))];
const stock = () => allIds().filter(have);
function setHave(id, v, until) {
  const e = v ? until ?? (have(id) ? useBy(id) : null) : null;
  put('p-' + id, { have: v, ...(e ? { exp: e } : {}) }); if (!v) tray = tray.filter(t => t !== id);
}
/* dates are plain local days, YYYY-MM-DD */
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (from, n) => { const [y, m, d] = from.split('-').map(Number); return day(new Date(y, m - 1, d + n)); };
const isDay = v => typeof v === 'string' && /^20\d\d-\d\d-\d\d$/.test(v) && plus(v, 0) === v;
let since = day(); try { since = localStorage.getItem(KEY + '-since') || since; localStorage.setItem(KEY + '-since', since); } catch {}
function useBy(id) { const p = get('p-' + id); return p ? p.exp || null : SAMPLE_DAYS[id] ? plus(since, SAMPLE_DAYS[id]) : null; }
function daysLeft(id) { const e = have(id) && useBy(id); if (!e) return null; const n = x => { const [y, m, d] = x.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; }; return n(e) - n(day()); }
const inDays = d => d < 0 ? 'Past its date' : d === 0 ? 'Today' : d === 1 ? '1 day' : d + ' days';
const SOON = 5;
const runningOut = () => stock().map(id => [id, daysLeft(id)]).filter(([, d]) => d !== null && d <= SOON).sort((a, b) => a[1] - b[1]);
const tag = id => { const d = daysLeft(id); return d === null || d > SOON ? '' : `<i class="due ${d < 0 ? 'past' : d < 3 ? 'hot' : ''}">${d < 0 ? 'Past date' : inDays(d)}</i>`; };
/* dishes that clear the most of what goes off first; anything past its date never counts */
function rescues() {
  const out = Object.fromEntries(runningOut().filter(([, d]) => d >= 0));
  return recipes().map(r => { const uses = r.ing.map(i => i[0]).filter(i => i in out); return { r, uses, pts: uses.reduce((a, i) => a + (SOON + 1 - out[i]) ** 2, 0) - lacking(r).length * 4 }; })
    .filter(x => x.uses.length).sort((a, b) => b.pts - a.pts || a.r.time - b.r.time);
}
/* "cherry tomatoes" are tomatoes, "tomato ketchup" is not: the known word has to end the name */
function recognise(text) {
  const t = text.toLowerCase().split(/[,(]/)[0].replace(/\s+(seeds?|powder|leaves|bulbs?|cloves?|bunch|fresh)\s*$/, '').trim();
  if (/(spring|green) onion|(rice|corn|coconut|almond|gram) flour|(garlic|onion|chilli) powder/.test(text.toLowerCase())) return ownId(text);
  let best = null;
  for (const id in INGREDIENTS) for (const w of INGREDIENTS[id].words.split(',')) if (new RegExp('(^|[^a-z])' + w + '(s|es)?$').test(t) && (!best || w.length > best[1])) best = [id, w.length];
  return best ? best[0] : ownId(text);
}
const ownId = text => { const t = text.trim().toLowerCase().replace(/s$/, ''); const same = n => n && n.toLowerCase().replace(/s$/, '') === t; return ofKind('i').find(([, d]) => same(d.n))?.[0] || Object.entries(wanted()).find(([, w]) => same(w[0]))?.[0] || null; };
function stockUp(name, until, aisle) {                 // known or brand new, returns its id
  name = name.trim().slice(0, 40); if (!name) return null;
  let id = recognise(name);
  if (!id) { id = 'x-' + slug(name); put('i-' + id, { n: name[0].toUpperCase() + name.slice(1), c: AISLE[aisle] ? aisle : aisleFor(name) }); }
  setHave(id, true, isDay(until) ? until : null); return id;
}
const pic = (i, cls = '') => `<span class="pic ${cls}"><img src="${i.img}" alt="" draggable="false">${i.letter ? `<b>${esc(i.letter)}</b>` : ''}</span>`;

/* ================= recipes and stars ================= */
const recipes = () => [...ofKind('r').map(([id, r]) => ({ ...r, id, own: true })), ...RECIPES];
const recipe = id => recipes().find(r => r.id === id);
const marks = id => get('m-' + id) || {};
function mark(id, k) {
  const m = { ...marks(id) }; m[k] = !m[k];
  if (k === 'tried' && m.tried) m.want = false;         // once cooked it leaves the wish pile
  if (k === 'want' && m.want) m.tried = false;
  put('m-' + id, m); return m;
}
const lacking = r => r.ing.filter(([id]) => !got(id));
const needs = r => { const l = lacking(r).map(([id, , n]) => info(id, n).n.toLowerCase()); return !l.length ? 'You have everything' : l.length > 2 ? `Needs ${l.length} things` : 'Needs ' + l.join(' and '); };
function matches() {
  const on = id => tray.includes(id) || (STAND_IN[id] || []).some(s => tray.includes(s));
  const floor = Math.min(2, tray.length), urge = Object.fromEntries(rescues().map(x => [x.r.id, Math.max(0, x.pts)])), score = m => m.hit * 3 - m.out * 2 - m.r.time / 60 + (urge[m.r.id] || 0) * .12;
  return recipes().map(r => ({ r, hit: r.ing.filter(([id]) => on(id)).length, out: lacking(r).length }))
    .filter(m => m.hit && m.hit >= floor).sort((a, b) => score(b) - score(a));
}
function similar(r) {
  const mine = new Set(r.ing.map(i => i[0]));
  return recipes().filter(o => o.id !== r.id).map(o => { const h = o.ing.filter(i => mine.has(i[0])).length; return [h / (mine.size + o.ing.length - h) + (o.cui === r.cui ? .15 : 0), o]; }).sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => x[1]);
}
/* the red tray, seven wells: middle, then clockwise from the top */
const WELL = [[0, 0]]; for (let k = 0; k < 6; k++) { const a = (90 - 60 * k) * Math.PI / 180; WELL.push([.575 * Math.cos(a), -.575 * Math.sin(a)]); }
const ORDER = [1, 2, 3, 4, 5, 6, 0];
function mise(r, S) {
  const b = S / 2.2 * .245 * 2 * .93;
  return `<div class="mise" style="--m:${S}px;--b:${b}px"><img src="img/tray1.webp" alt="">${[...r.ing].sort((a, b) => !!info(a[0]).letter - !!info(b[0]).letter).slice(0, 7).map(([id, , n], i) => { const [x, y] = WELL[ORDER[i]]; return pic(info(id, n), got(id) ? '' : 'lack').replace('<span', `<span style="left:${S / 2 + x * S / 2.2 - b / 2}px;top:${S / 2 + y * S / 2.2 - b / 2}px"`); }).join('')}</div>`;
}
const photo = r => r.photo || (r.asset && '/_blob/' + encodeURIComponent(r.asset));
const fit = (lines, max, px) => { const l = Math.max(...lines.map(x => x.length)); return `font-size:min(${max}px,${(px / l / .78).toFixed(1)}px)`; };
const STAR = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.6L12 17.6l-5.8 3.1 1.1-6.6L2.6 9.5l6.5-.9z"/></svg>';
const MIC = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"><path d="M12 3a3.4 3.4 0 0 1 3.4 3.4v5.2a3.4 3.4 0 0 1-6.8 0V6.4A3.4 3.4 0 0 1 12 3z" fill="currentColor"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const CAM = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 8.5h4l1.6-2.6h6.8L17 8.5h4v11H3z" stroke-linejoin="round"/><circle cx="12" cy="13.6" r="3.4"/></svg>';
const TALK = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3.5 5h17v11.5H11L6.5 20.5v-4h-3z"/></svg>';
const REEL = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 8.4v7.2l6-3.6z" fill="currentColor"/></svg>';
const reelUrl = v => { const m = String(v || '').trim().match(/^(?:https:\/\/)?(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(reels?|p)\/([\w-]{5,40})/i); return m ? `https://www.instagram.com/${m[1].toLowerCase() === 'p' ? 'p' : 'reel'}/${m[2]}/` : null; };
/* the source on Instagram, where it can also be saved; samples have none */
const reel = (s, html, cls) => { const u = reelUrl(s[2]); return u ? `<a class="${cls}" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${html}</a>` : `<button type="button" class="${cls}" data-noreel>${html}</button>`; };
const LOGO = '<div class="logo">Belt&amp;<br>Bowl</div>';
const SKINS = i => 'c' + (i + (i >> 2)) % 4;                 // neighbours never share a colour

let toastT;
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2600); }

/* ================= home: belt, tray, whip ================= */
let tray = [], beltItems = [], spin = 0, speed = 0, L = {}, whip = 0, landed = null;
const STEP = 22.5;
function layout() {
  const w = innerWidth, h = innerHeight, phone = w < 900 && w / h < 1.15;
  const s = phone ? Math.min(w / 420, h / 740) : Math.min(w / 1240, h / 790), W = w / s, H = h / s;
  L = phone ? { phone, s, W, H, S: 372, cx: W / 2, cy: Math.max(204, H * .27), b: 104 } : { phone, s, W, H, S: 560, cx: W / 2 + 6, cy: H / 2 - 24, b: 118, R: 1200, rx: -262 };
  L.dock = 84 / s;
}
function drawHome() {
  layout();
  const st = $('#stage'), { S, cx, cy, W, H, phone } = L, T = calm ? .02 : 8.6;
  st.className = 'stage' + (phone ? ' phone' : '') + (landed ? ' done' : '');
  st.style.cssText = `width:${W}px;height:${H}px;transform:scale(${L.s});--b:${L.b}px;--T:${T}s`;
  if (!phone) { const r = $('.ringbox'); r.style.cssText = `width:${L.R}px;height:${L.R}px;left:${L.rx - L.R / 2}px;top:${H / 2 - L.R / 2}px`; }
  drawBelt(); drawTray(); drawFinale(landed);
  if (landed) finishNow();
}
/* Desktop: a fixed set of places rides round the ring. A place that leaves the window comes back in
   at the other end with the next thing in stock, and a bowl you take is refilled, so there is never a hole. */
const PLACES = 12, EDGE = 108;
let feed = 0;
const onBelt = () => stock().filter(i => !tray.includes(i));
function nextUp(dir = 1) {
  const ids = onBelt(); if (!ids.length) return null;
  const seen = beltItems.map(b => b.id);
  for (let k = 0; k < ids.length; k++) { feed = (feed + dir + ids.length) % ids.length; if (!seen.includes(ids[feed])) return ids[feed]; }
  feed = (feed + dir + ids.length) % ids.length; return ids[feed];
}
const bowlHtml = id => { const f = info(id); return `${pic(f)}<span class="strip">${esc(f.n)}</span>${tag(id)}`; };
function fill(b, id, pop) { b.id = id; b.el.dataset.id = id; b.el.setAttribute('aria-label', `Add ${info(id).n.toLowerCase()} to the tray`); b.el.innerHTML = bowlHtml(id); b.el.classList.toggle('fresh', !!pop); }
function drawBelt() {
  const el = $('#belt'), ids = onBelt();
  el.style.bottom = L.phone ? L.dock + 'px' : '';
  if (!ids.length) { el.innerHTML = ''; beltItems = []; return; }
  if (L.phone) {                                       // the same row three times over, so it scrolls round for ever
    const keep = el.scrollLeft, one = c => ids.map(id => `<button type="button" class="bowl" data-id="${esc(id)}" ${c === 1 ? `aria-label="Add ${esc(info(id).n.toLowerCase())} to the tray"` : 'tabindex="-1" aria-hidden="true"'}>${bowlHtml(id)}</button>`).join('');
    el.innerHTML = [0, 1, 2].map(one).join(''); beltItems = []; const w = loopW(); el.scrollLeft = keep && keep < 2 * w ? keep : w; return;
  }
  const old = beltItems; beltItems = [];
  if (old.length !== PLACES || !old[0].el.isConnected) { el.innerHTML = ''; feed = -1; for (let i = 0; i < PLACES; i++) { const e = document.createElement('button'); e.type = 'button'; e.className = 'bowl'; el.append(e); const b = { el: e, a: i * STEP - 124 }; fill(b, nextUp()); beltItems.push(b); } }
  else { beltItems = old; old.forEach(b => ids.includes(b.id) ? fill(b, b.id) : fill(b, nextUp(), true)); }
  placeBelt(0);
}
const loopW = () => { const c = $('#belt').children, n = c.length / 3; return n >= 1 ? c[n].offsetLeft - c[0].offsetLeft : 0; };
$('#belt').addEventListener('scroll', () => { if (!L.phone) return; const e = $('#belt'), w = loopW(); if (!w) return; if (e.scrollLeft < w * .4) e.scrollLeft += w; else if (e.scrollLeft > w * 1.6) e.scrollLeft -= w; }, { passive: true });
function refill() {                                    // after the tray changes
  if (L.phone) return drawBelt();
  const ids = onBelt(); if (!ids.length || !beltItems.length) return drawBelt();
  beltItems.forEach(b => { if (!ids.includes(b.id)) fill(b, nextUp(), true); });
}
function placeBelt(turn) {
  if (L.phone || !beltItems.length) return;
  $('#ring').style.transform = `rotate(${spin}deg)`;
  const r = .8 * L.R / 2.06, cx = L.rx, cy = L.H / 2, all = PLACES * STEP;
  beltItems.forEach(b => {
    b.a += turn;
    while (b.a > all / 2) { b.a -= all; fill(b, nextUp()); }
    while (b.a < -all / 2) { b.a += all; fill(b, nextUp(-1)); }
    const off = Math.abs(b.a) > EDGE; b.el.style.visibility = off ? 'hidden' : 'visible'; if (off) return;
    const t = b.a * Math.PI / 180;
    b.el.style.transform = `translate(${(cx + r * Math.cos(t) - L.b / 2).toFixed(1)}px,${(cy + r * Math.sin(t) - L.b / 2).toFixed(1)}px)`;
  });
}
let last = 0;
function frame(t) {
  const dt = Math.min(.05, (t - last) / 1000); last = t;
  if (view === 'tray' && !L.phone && !document.hidden) {
    const p = whip ? (t - whip) / 1000 : 9, burst = p < 5 ? 260 * Math.sin(Math.min(1, p / 5) * Math.PI) ** 2 : 0;
    speed *= Math.pow(.04, dt);
    const idle = calm || holding || $('#belt').matches(':focus-within') ? 0 : 4.2;
    if (idle || burst || Math.abs(speed) > .3) { const d = (idle + burst + speed) * dt; spin += d; placeBelt(d); }
  }
  if (live.on) turnLive(dt);
  requestAnimationFrame(frame);
}
function drawTray(fresh) {
  const { S, cx, cy, W, H, phone } = L, u = S / 2.2, b = u * .245 * 2 * .93, box = $('#trayspot');
  box.style.cssText = `left:${cx - S / 2}px;top:${cy - S / 2}px;width:${S}px;height:${S}px;--b:${b}px`;
  let h = '<div class="traybase"></div><div class="wtr"><img src="img/tray1.webp" alt="Red serving tray with seven wells">';
  tray.forEach((id, i) => { const [x, y] = WELL[ORDER[i]], f = info(id); h += `<button type="button" class="well wbw ${id === fresh ? 'in' : ''}" data-id="${esc(id)}" aria-label="Take ${esc(f.n.toLowerCase())} off the tray" style="left:${S / 2 + x * u - b / 2}px;top:${S / 2 + y * u - b / 2}px;--dx:${-x * u}px;--dy:${-y * u}px">${pic(f)}</button>`; });
  if (tray.length < 7) { const [x, y] = WELL[ORDER[tray.length]], r = u * .2; h += `<div class="next" style="left:${S / 2 + x * u - r}px;top:${S / 2 + y * u - r}px;width:${2 * r}px;height:${2 * r}px"><span>${tray.length + 1}</span></div>`; }
  box.innerHTML = h + '</div>';
  refill();
  // the sign that talks back
  const m = matches(), n = tray.length, q = n ? 'What else<br>have you got?' : 'What have<br>you got?', sw = phone ? 208 : 292;
  const best = landed || m[0]?.r;
  const sgn = (c, a, bg, z, f = 34) => `<div class="flip ${c}"><div class="sign" style="inset:0;${phone ? 'zoom:.76;' : ''}"><small>${a}</small><strong style="font-size:${f}px">${bg}</strong><small>${z}</small></div></div>`;
  $('#homesign').style.cssText = `position:absolute;pointer-events:none;width:${sw}px;height:${sw * 440 / 760}px;` + (phone ? `left:14px;top:${cy + S / 2 - 34}px` : `left:${Math.max(200, cx - S / 2 - 150)}px;top:${H - L.dock - sw * 440 / 760 - 26}px`);
  $('#homesign').innerHTML = sgn('s1', n ? `${n} of 7` : 'The tray is empty', n === 7 ? 'That is<br>a full tray' : q, phone ? 'Tap a bowl' : 'Drag a bowl over, or tap it')
    + sgn('s2', 'Lid down', 'Hands off!', `Reading ${recipes().length} recipes`, 42) + sgn('s3', landed ? 'Best match' : 'Best match', best ? esc(best.name) : 'Nothing yet', best ? `${best.time} min` : 'Try another bowl', best && best.name.length > 13 ? 28 : 40);
  // receipt
  const s1 = $('#slip1'), dis = m.length ? '' : 'disabled';
  if (phone) {
    s1.style.cssText = `right:14px;top:${cy + S / 2 - 4}px;width:168px`; s1.className = 'slip';
    s1.innerHTML = `<h2>${m.length} ${m.length === 1 ? 'dish fits' : 'dishes fit'}</h2><hr class="dash"><button type="button" class="lime pop" data-whip ${dis} style="width:100%;padding:0">Whip it up</button>`;
  } else {
    s1.style.cssText = `right:${Math.max(36, (W - 1240) / 4)}px;top:${Math.max(60, cy - 270)}px;width:226px`; s1.className = 'slip';
    s1.innerHTML = `${LOGO}<h2 style="margin-top:12px">On your tray</h2><hr class="dash">${tray.map(id => `<button type="button" class="row" data-off="${esc(id)}"><span>${esc(info(id).n)}</span><span>1</span></button>`).join('')}<div class="row"><span>${n ? 'Next' : 'Nothing yet'}</span><span>...</span></div><hr class="dash"><div class="row"><span>Dishes</span><span>${m.length}</span></div><div class="row"><span>Fastest</span><span>${m.length ? Math.min(...m.map(x => x.r.time)) + ' min' : '...'}</span></div>${BARS}<button type="button" class="lime pop" data-whip ${dis} style="width:100%">Whip it up</button>`;
  }
}
const BARS = (() => { let x = 0, o = '', s = 5; while (x < 180) { s = s * 16807 % 2147483647; const a = 1 + s % 3; o += `<rect x="${x}" width="${a}" height="34"/>`; x += a + 1 + (s >> 4) % 3; } return `<svg class="bars" viewBox="0 0 180 34" preserveAspectRatio="none" aria-hidden="true">${o}</svg>`; })();
function drawFinale(best) {
  const { S, cx, cy, phone, H, W } = L, f = $('#finale'), P = S * 1.02, C = S * 1.08; f.style.cssText = `left:${cx}px;top:${cy}px`;
  if (!best) { f.innerHTML = ''; $('#slip2').innerHTML = ''; return; }
  const ph = photo(best);
  f.innerHTML = `<div class="pn" style="left:${-P / 2}px;top:${-P / 2}px;width:${P}px;height:${P}px">${ph ? `<div class="disc"></div><img src="${esc(ph)}" alt="${esc(best.name)}" style="object-fit:cover;${best.own ? 'border-radius:50%' : ''}">` : mise(best, P)}</div>`
    + [0, 1, 2].map(i => `<div class="st" style="left:${(i - 1.5) * S * .19}px;top:${-S * .25 + i % 2 * 50}px;width:${S * .26}px;height:${S * .5}px;animation-delay:${i * .14}s"></div>`).join('')
    + `<div class="cl" style="left:${-C / 2}px;top:${-C / 2}px;width:${C}px;height:${C}px"><div class="disc"></div><img src="img/cloche.webp" alt=""><svg viewBox="0 0 600 600" aria-hidden="true"><path id="arc" d="M124 300a176 176 0 1 1 352 0a176 176 0 1 1-352 0" fill="none"/><g font-family="Gasoek One" font-size="47" letter-spacing="3"><text fill="rgba(255,255,255,.75)" transform="translate(1.6,1.8)"><textPath href="#arc">BELT &amp; BOWL  •  BELT &amp; BOWL  •</textPath></text><text fill="rgba(34,32,30,.62)"><textPath href="#arc">BELT &amp; BOWL  •  BELT &amp; BOWL  •</textPath></text></g></svg></div>`;
  const m = matches(), top = m.slice(0, 3), s2 = $('#slip2');
  s2.className = 'slip'; s2.style.cssText = phone ? `left:${W / 2 - 160}px;bottom:${L.dock + 6}px;width:320px;padding-top:16px` : `right:${Math.max(28, (W - 1240) / 4)}px;top:${Math.max(60, cy - 270)}px;width:246px`;
  s2.innerHTML = `${phone ? '' : LOGO}<h2 style="margin-top:${phone ? 0 : 12}px">${m.length} ${m.length === 1 ? 'dish fits' : 'dishes fit'}</h2><hr class="dash">${top.map(x => `<button type="button" class="dish" data-open="${esc(x.r.id)}"><b>${esc(x.r.name)}<i>${x.r.time} min</i></b>${esc(needs(x.r))}</button>`).join('')}<button type="button" class="lime pop" data-open="${esc(top[0]?.r.id)}" style="width:100%;margin-top:8px">Cook the first</button><button type="button" class="lnk" data-clear style="display:block;margin:2px auto -8px">Clear the tray</button>`;
}
function whipUp() {
  const m = matches(); if (!m.length || whip) return;
  landed = m[0].r; drawTray(); drawFinale(landed);
  const st = $('#stage'); st.classList.remove('go', 'done'); void st.offsetWidth; st.classList.add('go'); whip = performance.now();
  const T = calm ? 50 : 8700, mine = whip; setTimeout(() => { if (whip === mine) endWhip(); }, T);
}
function endWhip() { whip = 0; $('#slip2 .lime')?.focus({ preventScroll: true }); }
function finishNow() { const st = $('#stage'); st.classList.add('go'); st.getAnimations({ subtree: true }).forEach(a => { try { a.finish(); } catch {} }); whip = 0; }
function clearTray() { tray = []; landed = null; whip = 0; $('#stage').classList.remove('go', 'done'); drawTray(); drawFinale(null); }
function addToTray(id, from) {
  if (landed || tray.includes(id)) return;
  if (tray.length > 6) return toast('Seven is the lot. Take one off first.');
  tray.push(id);
  if (!from || calm) return drawTray(id);
  // fly from where it was to its well
  const [x, y] = WELL[ORDER[tray.length - 1]], u = L.S / 2.2 * L.s, size = L.S / 2.2 * .245 * 2 * .93 * L.s, tx = L.cx * L.s + x * u - size / 2, ty = L.cy * L.s + y * u - size / 2;
  const g = ghost(id); refill();
  const k = size / from.w;
  g.style.setProperty('--b', from.w + 'px'); g.style.transformOrigin = '0 0';
  g.animate([{ transform: `translate(${from.x}px,${from.y}px) scale(1)` }, { transform: `translate(${(from.x + tx) / 2}px,${Math.min(from.y, ty) - 60}px) scale(${(1 + k) / 2 * 1.22}) `, offset: .5 }, { transform: `translate(${tx}px,${ty}px) scale(${k})` }], { duration: from.quick ? 180 : 520, easing: 'cubic-bezier(.4,0,.5,1)' }).onfinish = () => { g.remove(); if (tray.includes(id)) drawTray(id); };
}
function ghost(id) { const g = document.createElement('div'); g.className = 'ghost'; g.innerHTML = pic(info(id)); g.firstChild.style.cssText = 'position:absolute;inset:0;display:block'; document.body.append(g); return g; }
let holding = null;
/* A pull along the belt turns it, a pull across it towards the tray lifts the bowl off. */
const onRing = e => { const x = e.clientX / L.s - L.rx, y = e.clientY / L.s - L.H / 2; return { a: Math.atan2(y, x) * 180 / Math.PI, r: Math.hypot(x, y) }; };
$('#stage').addEventListener('pointerdown', e => {
  if (e.button || !e.isPrimary || whip) return;
  const b = e.target.closest('#belt .bowl'), p = L.phone ? null : onRing(e);
  if (!b && (L.phone ? e.pointerType === 'touch' || !e.target.closest('#belt') : p.r > L.R / 2 || e.target.closest('button'))) return;
  holding = { b, x: e.clientX, y: e.clientY, a: p?.a, sx: $('#belt').scrollLeft, t: e.timeStamp, v: 0, g: null, mode: '' };
  if (b && !landed) { const r = b.querySelector('.pic').getBoundingClientRect(); Object.assign(holding, { id: b.dataset.id, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width }); }
});
function lift(h, e) { h.mode = 'lift'; h.g = ghost(h.id); h.g.style.setProperty('--b', h.w + 'px'); h.b.style.opacity = .3; try { h.b.setPointerCapture(e.pointerId); } catch {} }
addEventListener('pointermove', e => {
  const h = holding; if (!h) return;
  const p = L.phone ? null : onRing(e);
  if (!h.mode) {
    const x = e.clientX - h.x, y = e.clientY - h.y; if (Math.hypot(x, y) < 8) return;
    const t = (h.a || 0) * Math.PI / 180, out = L.phone ? Math.abs(y) : x * Math.cos(t) + y * Math.sin(t), along = L.phone ? Math.abs(x) : Math.abs(y * Math.cos(t) - x * Math.sin(t));
    if (h.id && (out > along || L.phone && e.pointerType === 'touch')) lift(h, e);
    else { h.mode = 'slide'; document.body.classList.add('sliding'); try { $('#stage').setPointerCapture(e.pointerId); } catch {} }
  }
  if (h.mode === 'slide') {
    if (L.phone) { const el = $('#belt'), d = h.x - e.clientX, was = el.scrollLeft; h.x = e.clientX; el.scrollLeft = was + d / L.s; return; }
    if (h.id && p.r > L.R / 2 + 30 && h.b.dataset.id === h.id) { document.body.classList.remove('sliding'); lift(h, e); }
    else { let d = p.a - h.a; if (d > 180) d -= 360; if (d < -180) d += 360; const dt = Math.max(1, e.timeStamp - h.t); h.v = h.v * .6 + d / dt * 400; h.a = p.a; h.t = e.timeStamp; speed = 0; spin += d; placeBelt(d); return; }
  }
  h.px = e.clientX - h.dx; h.py = e.clientY - h.dy; h.g.style.transform = `translate(${h.px}px,${h.py}px) scale(1.12)`;
  $('#trayspot').classList.toggle('over', overTray(e));
});
const overTray = e => Math.hypot(e.clientX - L.cx * L.s, e.clientY - L.cy * L.s) < L.S / 2 * L.s;
let justDragged = 0, slid = 0;
/* Rows that scroll sideways can also be pulled with a mouse, and glide a little when let go. Touch already does this itself. */
let row = null, glide = 0;
addEventListener('pointerdown', e => {
  const el = e.target.closest('#cupscroll.open,.ingbelt,.aisles,.tabs'); cancelAnimationFrame(glide); if (!el || e.button || e.pointerType === 'touch') return;
  row = { el, x: e.clientX, left: el.scrollLeft, on: false, v: 0, px: e.clientX, t: e.timeStamp };
});
addEventListener('pointermove', e => {
  const h = row; if (!h) return; if (!(e.buttons & 1)) return letGo(e);
  if (!h.on) { if (Math.abs(e.clientX - h.x) < 6 || h.el.scrollWidth <= h.el.clientWidth) return; h.on = true; h.x = e.clientX; document.body.classList.add('sliding'); }
  h.el.scrollLeft = h.left - (e.clientX - h.x); h.v = h.v * .6 + (h.px - e.clientX) / Math.max(1, e.timeStamp - h.t) * .4; h.px = e.clientX; h.t = e.timeStamp;
});
function letGo(e) {
  const h = row; row = null; if (!h?.on) return; document.body.classList.remove('sliding'); slid = performance.now();
  if (calm || e.timeStamp - h.t > 90) return;
  let v = h.v, x = h.el.scrollLeft, was = performance.now();
  const go = n => { const dt = Math.min(40, n - was); was = n; h.el.scrollLeft = x += v * dt; v *= Math.pow(.996, dt); if (Math.abs(v) > .03) glide = requestAnimationFrame(go); }; glide = requestAnimationFrame(go);
}
addEventListener('pointerup', letGo); addEventListener('pointercancel', letGo);
addEventListener('click', e => { if (e.detail && performance.now() - slid < 120) { e.stopPropagation(); e.preventDefault(); } }, true);
addEventListener('dragstart', e => { if (e.target.closest?.('#stage,#cupscroll,.ingbelt')) e.preventDefault(); });
function drop(e, cancel) {
  const h = holding; holding = null; if (!h) return; document.body.classList.remove('sliding'); if (h.b) h.b.style.opacity = '';
  if (h.mode === 'slide') { slid = justDragged = performance.now(); if (!calm && !L.phone && e.timeStamp - h.t < 90) speed = clamp(-160, h.v, 160); return; } $('#trayspot').classList.remove('over');
  if (!h.g) return;
  justDragged = performance.now(); h.g.remove();
  if (!cancel && overTray(e)) addToTray(h.id, { x: h.px, y: h.py, w: h.w, quick: true });
}
addEventListener('pointerup', e => drop(e)); addEventListener('pointercancel', e => drop(e, true));
$('#belt').addEventListener('click', e => { const b = e.target.closest('.bowl'); if (!b || performance.now() - justDragged < 250) return; const r = b.querySelector('.pic').getBoundingClientRect(); addToTray(b.dataset.id, { x: r.left, y: r.top, w: r.width }); });
$('#tray').addEventListener('wheel', e => { if (!L.phone) speed = clamp(-160, speed + (e.deltaY || e.deltaX) * .5, 160); }, { passive: true });
$('#stage').addEventListener('click', e => {
  const t = e.target.closest('button'); 
  if (whip && !calm && performance.now() - whip > 600 && !t?.dataset.open) return finishNow();
  if (!t) return;
  if (t.classList.contains('well') || t.dataset.off) { const id = t.dataset.off || t.dataset.id; tray = tray.filter(x => x !== id); drawTray(); }
  else if ('whip' in t.dataset) whipUp(); else if ('clear' in t.dataset) clearTray();
});

/* ================= pantry ================= */
let anims = [], opened = false, idea = 0;
function drawPantry(dropId) {
  const s = innerHeight / 900, by = {}; stock().forEach(i => (by[info(i).c] ||= []).push(i));
  const size = i => { const j = info(i).jar; return j ? [j[1] * .86, j[2] * .86] : [112, 112]; };
  // an aisle with nothing in it keeps a spot open, except the two that many kitchens never need
  const rows = [AISLES.slice(0, 5), AISLES.slice(5)].map(r => r.map(([c, n]) => ({ c, n, ids: by[c] || [] })).filter(x => x.ids.length || !['meat', 'other'].includes(x.c)));
  const long = r => r.reduce((a, x) => a + Math.max(180, x.ids.reduce((b, i) => b + Math.max(size(i)[0], info(i).n.length * 8 + 26) + 14, 0)) + 46, 0);
  const W = Math.max(innerWidth / s, 1150, Math.max(...rows.map(long)) / .86);
  const thing = i => { const f = info(i), [w, h] = size(i); return `<button type="button" class="jar ${f.jar ? '' : 'bowlup'} ${i === dropId ? 'drop' : ''}" data-jar="${esc(i)}" aria-label="${esc(f.n)}${daysLeft(i) === null ? '' : ', ' + inDays(daysLeft(i)) + (daysLeft(i) > 0 ? ' left' : '')}" style="width:${w}px;height:${h}px;--b:${w}px">${f.jar ? `<img src="img/${f.jar[0]}.webp" alt="">` : pic(f)}<span class="strip">${esc(f.n)}</span>${tag(i)}</button>`; };
  const c = $('#cup'); c.style.cssText = `width:${W}px;height:900px;transform:scale(${s})`; c.style.perspectiveOrigin = '50% 44%';
  $('#cupscroll').firstElementChild.style.marginRight = `${W * s - W}px`;
  const shelves = `<img src="img/in1.jpg" alt="">${rows.map((r, k) => `<div class="shelf" data-y="${[299, 590][k]}" style="bottom:${900 - [299, 590][k]}px;height:0;--lh:${[176, 206][k]}px">${r.map(x => `<section class="aisle" data-aisle="${x.c}" aria-label="${esc(x.n)}">${x.ids.map(thing).join('') || `<button type="button" class="gap" data-stock="${x.c}" aria-label="Add to ${esc(x.n.toLowerCase())}">+</button>`}<h2>${esc(x.n)}</h2><i class="beam"></i><i class="lamp"></i></section>`).join('')}</div>`).join('')}<div class="dim"></div>`;
  if (c.firstChild) { $('.inside').innerHTML = shelves; }
  else c.innerHTML = `<div class="cam"><div class="case"></div><div class="inside">${shelves}</div><div class="dk"></div>${['l', 'r'].map(d => `<div class="leaf ${d}"><div class="back"></div><button type="button" class="front" data-doors aria-label="Open the pantry doors"><img src="img/d1${d.toUpperCase()}.jpg" alt=""><b class="rough">${d === 'l' ? 'Pan' : 'try'}</b></button></div>`).join('')}</div>`;
  L.cupW = W * s; drawPantryUi(); light(spot);
}
const andList = ids => ids.map(i => info(i).n).join(', ').replace(/, ([^,]*)$/, ' and $1');
function drawPantryUi() {
  const late = runningOut().filter(([, d]) => d < 0).map(x => x[0]), save = rescues().slice(0, 3), can = DIY.filter(d => d.need.every(got));
  const ideas = [...(late.length ? [{ late }] : []), ...save.map(x => ({ dish: x })), ...can.map(d => ({ diy: d }))], x = ideas[idea % (ideas.length || 1)];
  const sign = (a, b, c, f) => `<div class="sign"><small>${a}</small><strong style="font-size:${f}px">${b}</strong><small>${c}</small></div>`, more = ideas.length > 1 ? '<button type="button" class="dark" data-idea>Another</button>' : '';
  const first = x?.dish && x.dish.uses.slice().sort((a, b) => daysLeft(a) - daysLeft(b))[0];
  $('#pantryui').innerHTML = `<nav class="aisles" aria-label="Aisles">${AISLES.filter(([c]) => document.querySelector(`.aisle[data-aisle=${c}]`)).map(([c, n]) => `<button type="button" class="tab" data-go="${c}">${esc(n)}</button>`).join('')}</nav>`
    + (!x ? sign('Nearly bare', 'What did<br>you buy?', 'Tap an empty spot', 34) + '<div class="acts"><button type="button" class="lime pop" data-stock>Stock up</button></div>'
    : x.late ? sign('Past the date', esc(andList(x.late)), 'Check before you cook', x.late.length > 2 ? 26 : 34) + `<div class="acts"><button type="button" class="lime pop" data-jar="${esc(x.late[0])}">Check it</button>${more}</div>`
    : x.dish ? sign(`${esc(info(first).n)}: ${daysLeft(first) ? inDays(daysLeft(first)) + ' left' : 'use it today'}`, esc(x.dish.r.name), x.dish.uses.length > 1 ? `Saves ${x.dish.uses.length} things in time` : `${x.dish.r.time} min`, x.dish.r.name.length > 15 ? 28 : 36) + `<div class="acts"><button type="button" class="lime pop" data-open="${esc(x.dish.r.id)}">Cook this</button>${more}</div>`
    : sign(`No ${esc(x.diy.n.toLowerCase())}?`, esc(andList(x.diy.need)), `${x.diy.min} min. You have it all.`, x.diy.need.length > 3 ? 29 : 35) + `<div class="acts"><button type="button" class="lime pop" data-diy="${DIY.indexOf(x.diy)}">Show me how</button>${more}</div>`)
    + `<div class="close">${caps.see ? `<button type="button" class="dark" data-photos>${CAM}<span>Add by photo</span></button>` : ''}<button type="button" class="dark" data-stock>+ Add</button></div>`;
  $('#pantryui').classList.toggle('off', !opened); if (spot) document.querySelector(`[data-go=${spot}]`)?.setAttribute('aria-pressed', true);
}
// one aisle under its own lamp, the rest of the pantry in the dark. Tap it again, or anywhere dark, for the lights
let spot = null;
function light(c) {
  spot = c; const el = c && document.querySelector(`.aisle[data-aisle=${c}]`), ins = $('.inside'); if (!el) spot = null;
  document.querySelectorAll('.aisle').forEach(a => a.classList.toggle('lit', a === el));
  document.querySelectorAll('[data-go]').forEach(b => b.setAttribute('aria-pressed', b.dataset.go === spot));
  $('#pantry').classList.toggle('spot', !!el); if (!el) return;
  const y = +el.parentNode.dataset.y;
  for (const [k, v] of [['--x', el.parentNode.offsetLeft + el.offsetLeft + el.offsetWidth / 2], ['--y', y - 70], ['--rx', el.offsetWidth * .62 + 90], ['--ry', 200]]) ins.style.setProperty(k, v + 'px');
}
function goAisle(c) {
  if (spot === c) return light(null);
  const el = document.querySelector(`.aisle[data-aisle=${c}]`), sc = $('#cupscroll'), r = el.getBoundingClientRect();
  sc.scrollTo({ left: sc.scrollLeft + r.left + r.width / 2 - innerWidth / 2, behavior: calm ? 'auto' : 'smooth' });
  light(c);
}
const middle = () => { $('#cupscroll').scrollLeft = (L.cupW - innerWidth) / 2; };      // the two doors meet in the middle of the screen
function swing(open) {
  const sc = $('#cupscroll'), s = innerHeight / 900, W = L.cupW / s;
  const kc = Math.min(.8, innerWidth / ((W + 130) * s));
  if (!anims.length || open) {
    anims.forEach(a => a.cancel());
    const D = 3600, o = { duration: D, fill: 'both' }, A = (q, k, x) => [...document.querySelectorAll('#cup ' + q)].map((e, i) => e.animate(k, { ...o, ...(x ? x(i) : {}) }));
    const e1 = 'cubic-bezier(.3,0,.6,1)', e2 = 'cubic-bezier(.5,0,.15,1)';
    anims = [
      ...A('.cam', [{ transform: `scale(${kc})`, offset: 0 }, { transform: `scale(${kc})`, offset: .16, easing: 'cubic-bezier(.6,0,.2,1)' }, { transform: 'none', offset: 1 }]),
      ...A('.leaf.l', [{ transform: 'rotateY(0)' }, { transform: 'rotateY(0)', offset: .08, easing: e1 }, { transform: 'rotateY(-7deg)', offset: .16 }, { transform: 'rotateY(-5deg)', offset: .23, easing: e2 }, { transform: 'rotateY(-132deg)', offset: .84 }, { transform: 'rotateY(-128deg)', offset: 1 }]),
      ...A('.leaf.r', [{ transform: 'rotateY(0)' }, { transform: 'rotateY(0)', offset: .11, easing: e1 }, { transform: 'rotateY(6deg)', offset: .19 }, { transform: 'rotateY(5deg)', offset: .26, easing: e2 }, { transform: 'rotateY(132deg)', offset: .87 }, { transform: 'rotateY(128deg)', offset: 1 }]),
      ...A('.dk', [[0, .86], [.36, .86], [.39, .35], [.41, .8], [.46, .7], [.48, .2], [.51, .5], [.62, 0], [1, 0]].map(([offset, opacity]) => ({ offset, opacity }))),
      ...A('.jar', [{ transform: 'none' }, { transform: 'none', offset: .5 }, { transform: 'translateY(-16px) rotate(-3deg)', offset: .57 }, { transform: 'none', offset: .64 }, { transform: 'translateY(-4px) rotate(1.5deg)', offset: .69 }, { transform: 'none', offset: .74 }, { transform: 'none' }], i => ({ fill: 'none', delay: i * 37 % 11 * 28 })),
    ];
    anims.forEach(a => { a.pause(); a.currentTime = 0; });
  }
  opened = open; middle();
  document.querySelectorAll('#cup .leaf').forEach(l => { l.style.pointerEvents = open ? 'none' : ''; l.inert = open; }); $('.inside').inert = !open;
  if (open) { anims.forEach(a => { a.playbackRate = 1; a.play(); }); setTimeout(() => { if (opened) sc.classList.add('open'); }, calm ? 0 : 3000); setTimeout(() => $('#pantryui').classList.toggle('off', !opened), calm ? 0 : 2700); }
  if (calm) anims.forEach(a => a.finish());
}
function resetPantry() { light(null); anims.forEach(a => a.cancel()); anims = []; opened = false; $('#cupscroll').classList.remove('open'); }
$('#pantry').addEventListener('click', e => {
  if (e.target.closest('.dim')) return light(null);
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.go) goAisle(t.dataset.go); else if ('photos' in t.dataset) photoPanel(); else if ('stock' in t.dataset) stockPanel('', t.dataset.stock); else if ('idea' in t.dataset) { idea++; drawPantryUi(); }
  else if (t.dataset.diy) diyPanel(DIY[t.dataset.diy]); else if (t.dataset.jar) jarPanel(t.dataset.jar);
});

/* ================= the panel on the right ================= */
let back = null, closing = null;
function panel(html, onClose) {
  if ($('#panel').hidden) back = document.activeElement;
  closing?.(); closing = onClose || null;
  const p = $('#panel'); p.innerHTML = `<button type="button" class="x" data-x aria-label="Close">&#215;</button>` + html;
  p.hidden = $('#veil').hidden = false; p.scrollTop = 0; p.querySelector('.x').focus({ preventScroll: true });
}
function shut() { if ($('#panel').hidden) return; closing?.(); closing = null; $('#panel').hidden = $('#veil').hidden = true; if (back?.isConnected) back.focus({ preventScroll: true }); }
$('#veil').addEventListener('click', shut);
addEventListener('keydown', e => {
  if ($('#panel').hidden) { if (e.key === 'Escape' && spot) light(null); return; }
  if (e.key === 'Escape') shut();
  if (e.key === 'Tab') { const f = [...$('#panel').querySelectorAll('button:not(:disabled),input,textarea,a')].filter(x => x.offsetParent); const a = f[0], z = f.at(-1); if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
});
function stockPanel(msg = '', aisle = '') {
  const item = i => { const f = info(i); return `<button type="button" data-tog="${esc(i)}" aria-pressed="${have(i)}">${pic(f)}${esc(f.n)}${tag(i)}</button>`; };
  const ids = allIds(), order = [...AISLES].sort((a, b) => (b[0] === aisle) - (a[0] === aisle));
  panel(`<h2 id="ptitle">What is in?</h2><p style="margin:0">Tap to add something, or tap again when it runs out.</p>
    <form class="buy" id="buy" data-aisle="${esc(aisle)}"><label>Bought something?<input id="buyname" autocomplete="off" placeholder="${aisle ? 'Something for ' + esc(AISLE[aisle].toLowerCase()) : 'Name it'}"></label><label>Use by, if it has one<input id="buyexp" type="date" min="${day()}"></label><button class="lime">Add</button></form>
    ${caps.see ? `<button type="button" class="line" data-photos style="width:100%">${CAM} Add from photos</button>` : ''}
    <p id="stockmsg" role="status" style="margin:10px 0 0">${esc(msg)}</p>
    ${order.map(([c, n]) => { const x = ids.filter(i => info(i).c === c); return x.length ? `<h3>${esc(n)}</h3><div class="stock">${x.map(item).join('')}</div>` : ''; }).join('')}`, refresh);
}
const aisleSelect = (c, attr) => `<select ${attr}>${AISLES.map(([k, n]) => `<option value="${k}" ${k === c ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
function jarPanel(id) {
  const f = info(id), d = daysLeft(id), rs = recipes().filter(r => r.ing.some(i => i[0] === id));
  panel(`<h2 id="ptitle">${esc(f.n)}</h2><div style="--b:170px;margin:12px 0;position:relative;height:170px">${pic(f).replace('<span', '<span style="position:absolute;width:170px;height:170px"')}</div>
    <div class="pair"><label>Use by<input type="date" data-exp="${esc(id)}" value="${esc(useBy(id) || '')}"></label><label>Aisle${aisleSelect(f.c, `data-aisle-of="${esc(id)}"`)}</label></div><p id="duemsg" role="status" class="duemsg">${dueText(d)}</p>
    <div class="btns"><button type="button" class="lime" data-ontray="${esc(id)}">Put it on the tray</button><button type="button" class="line" data-used="${esc(id)}">Used it up</button></div>${rs.length ? `<h3>Goes into</h3>${rs.map(rowFor).join('')}` : ''}`, refresh);
}
const dueText = d => d === null ? 'Add a date and dishes that use it move up when it gets close.' : d < 0 ? 'Past its date. If the packet says use by, bin it. If it says best before, check it first.' : d === 0 ? 'Use it today.' : `${inDays(d)} left.`;
const rowFor = r => `<button type="button" class="dish" style="background:none;border-bottom:1px solid rgba(29,26,24,.25)" data-open="${esc(r.id)}"><b>${esc(r.name)}<i>${r.time} min</i></b>${esc(needs(r))}</button>`;
function diyPanel(d) { panel(`<h2 id="ptitle">${esc(d.n)}</h2><p style="margin:0">${d.min} minutes, from what you have.</p><div class="useb" style="--b:100px;margin:18px 0">${d.need.map(i => pic(info(i))).join('')}</div><ol class="how">${d.how.map(h => `<li>${esc(h)}</li>`).join('')}</ol><button type="button" class="lime" data-made="${esc(d.n)}">Made it, put it on the shelf</button>`); }
$('#panel').addEventListener('submit', e => {
  e.preventDefault(); const f = e.target;
  if (f.id === 'buy') { const x = $('#buyexp').value, id = stockUp($('#buyname').value, x, f.dataset.aisle); if (id) { stockPanel(info(id).n + (x ? ' is in. ' + dueText(daysLeft(id)) : ' is in.'), f.dataset.aisle); $('#buyname').focus(); } }
  if (f.id === 'ask') askKitchen($('#q').value);
});
$('#panel').addEventListener('change', e => {
  const c = e.target, id = c.dataset.exp || c.dataset.aisleOf; if (!id) return;
  if (c.dataset.exp) { put('p-' + id, { have: true, ...(isDay(c.value) ? { exp: c.value } : {}) }); $('#duemsg').textContent = dueText(daysLeft(id)); }
  else put('i-' + id, { ...(INGREDIENTS[id] ? {} : { n: info(id).n }), c: c.value });
});
$('#panel').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
  if ('x' in d) shut();
  else if (d.tog) { setHave(d.tog, !have(d.tog)); t.setAttribute('aria-pressed', have(d.tog)); }
  else if (d.ontray) { shut(); if (landed) clearTray(); if (tray.length < 7 && !tray.includes(d.ontray)) tray.push(d.ontray); location.hash = 'tray'; }
  else if (d.used) { setHave(d.used, false); shut(); drawPantry(); toast(info(d.used).n + ' is off the shelf'); }
  else if (d.made) { const id = stockUp(d.made); shut(); drawPantry(id); toast(d.made + ' is on the shelf'); }
  else if ('photos' in d) photoPanel();
  else if ('pick' in d) $('#shots').click();
  else if (d.unshot) { shots.splice(+d.unshot, 1); photoPanel(); }
  else if ('read' in d) readShots();
  else if ('putin' in d) putShots();
  else if (d.sug) askKitchen(t.textContent);
  else if ('golive' in d) openLive();
  else if ('fresh' in d) { abort?.abort(); talk = []; put('c-now', { m: [] }); askPanel(); }
});

/* ================= the wall of recipes ================= */
let tab = 'all', query = '';
const card = (r, i = 0) => { const m = marks(r.id), ph = photo(r), t = r.title || [r.name]; return `<article class="card ${SKINS(i)}"><h3 style="${fit(t, 54, 200)}">${t.map(esc).join('<br>')}</h3><a class="go2" href="#recipe-${esc(r.id)}" aria-label="${esc(r.name)}, ${r.time} minutes"></a><button type="button" class="star" data-star="${esc(r.id)}" aria-pressed="${!!m.star}" aria-label="Star ${esc(r.name)}">${STAR}</button><div class="art">${ph ? `<img src="${esc(ph)}" alt="" class="${r.own ? 'own' : ''}">` : mise(r, 300)}</div><span class="strip">${r.time} min</span>${m.tried ? '<span class="stamp">Tried it</span>' : m.want ? '<span class="stamp want">Want to try</span>' : ''}</article>`; };
function drawRecipes() {
  const all = recipes(), rush = rescues().length;
  const count = { star: 0, want: 0, tried: 0 }; all.forEach(r => { const m = marks(r.id); for (const k in count) if (m[k]) count[k]++; });
  const tabs = [['all', 'All'], ['star', 'Starred', count.star], ['want', 'Want to try', count.want], ['tried', 'Tried it', count.tried], ['soon', 'Use it up', rush]];
  $('#recipes').innerHTML = `<div class="wrap"><header class="top"><h1 class="rough">Recipes</h1><div class="find"><input id="find" type="search" placeholder="Dish, cuisine or ingredient" aria-label="Search recipes" value="${esc(query)}"></div></header><div class="tabs" role="group" aria-label="Show">${tabs.map(([k, n, c]) => `<button type="button" class="tab" data-tab="${esc(k)}" aria-pressed="${tab === k}">${esc(n)}${c ? `<b class="cnt" aria-label="${c} recipe${c === 1 ? '' : 's'}">${c}</b>` : ''}</button>`).join('')}</div><div id="wall"></div></div>`;
  drawWall();
}
function drawWall() {
  const q = query.trim().toLowerCase(); let rs = recipes();
  const save = tab === 'soon' && rescues();
  if (save) rs = save.map(x => x.r); else if (tab !== 'all') rs = rs.filter(r => marks(r.id)[tab]);
  const any = rs.length; if (q) rs = rs.filter(r => (r.name + ' ' + r.cui + ' ' + r.ing.map(([i, , n]) => info(i, n).n).join(' ')).toLowerCase().includes(q));
  let h = save && any ? `<p class="note" style="margin:4px 0 0">Ordered by what goes off first: ${esc(andList(runningOut().filter(([, d]) => d >= 0).map(x => x[0])))}.</p>` : '';
  const EMPTY = { star: ['No stars yet', 'Tap the star on any recipe to keep it here.'], want: ['Nothing on the wish pile', 'Open a recipe and choose Want to try.'], tried: ['Nothing cooked yet', 'Finish a recipe and stamp it Tried it.'], soon: ['Nothing is about to go off', 'Add use-by dates in the pantry and dishes show up here in time.'] };
  if (!rs.length) { const [a, b] = any ? ['No match', 'Try a dish, a cuisine or one ingredient.'] : EMPTY[tab]; h += `<div class="empty"><h2>${a}</h2><p>${b}</p>${any ? '' : '<button type="button" class="lime" data-tab="all">See all recipes</button>'}</div>`; }
  else if (tab === 'all' && !q) { rs.sort((a, b) => (a.cui || 'Mine').localeCompare(b.cui || 'Mine')); h += `<div class="cards">${rs.map((r, i) => `<div><h2 class="cuis">${esc(r.cui || 'Mine')}</h2>${card(r, i)}</div>`).join('')}</div>`; }
  else h += `<div class="cards" style="margin-top:12px">${rs.map(card).join('')}</div>`;
  $('#wall').innerHTML = h + (tab === 'all' ? '<p class="note">These are sample recipes with sample reel counts. Yours replace them once your saved reels are in.</p>' : '');
}
$('#recipes').addEventListener('input', e => { if (e.target.id === 'find') { query = e.target.value; drawWall(); } });
$('#recipes').addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; if (t.dataset.tab) { tab = t.dataset.tab; const x = $('.tabs').scrollLeft; drawRecipes(); $('.tabs').scrollLeft = x; } });

/* ================= one recipe ================= */
let cur = null, step = 0;
function drawRecipe() {
  const r = recipe(cur); if (!r) { location.hash = 'recipes'; return; }
  step = clamp(0, step, r.steps.length - 1);
  const m = marks(r.id), ph = photo(r), phone = innerWidth <= 820, D = phone ? Math.min(innerWidth * .98, 480) : Math.min(innerWidth * .47, innerHeight * .9, 780), t = r.title || [r.name], out = lacking(r);
  const tw = phone ? Math.min(560, innerWidth * .96 - 32) - 44 : Math.min(700, innerWidth * .54) * .86;
  $('#recipe').innerHTML = `<section class="hero"><div class="left"><div class="torn"><h1 class="rough" style="${fit(t, 172, tw)}">${t.map(esc).join('<br>')}</h1><button type="button" class="star big" data-star="${esc(r.id)}" aria-pressed="${!!m.star}" aria-label="Star ${esc(r.name)}">${STAR}</button></div><div class="meta"><div class="sign"><small>${esc(r.note || `Serves ${r.serves}`)}</small><strong style="font-size:${phone ? 30 : 40}px">${r.time} minutes</strong><small>${esc(needs(r))}</small></div>${r.src?.length ? `<div class="stills">${r.photo ? r.src.map(s => reel(s, `<i></i>${esc(s[1])}`, 'still')).join('') : ''}<span class="strip" ${r.photo ? '' : 'style="position:static"'}>${r.src.length === 1 ? 'From 1 reel' : `${r.src.length} reels, one recipe`}</span></div>` : ''}</div>
    <div class="keep"><button type="button" data-mark="want" aria-pressed="${!!m.want}">Want to try</button><button type="button" data-mark="tried" aria-pressed="${!!m.tried}">Tried it</button>${r.src?.length ? reel(r.src[0], REEL + 'Watch the reel', 'reelbtn') : ''}</div></div>
    <div class="dishpic" style="--m:${D}px">${ph ? `<img src="${esc(ph)}" alt="${esc(r.name)}" class="${r.own ? 'own' : ''}">` : mise(r, D)}</div></section>
  <section class="ingbelt" aria-label="Ingredients"></section>
  <section class="method"><div id="stepbox"></div>${out.length ? `<div class="alt"><div><h3>Missing ${out.length === 1 ? 'one thing' : out.length + ' things'}</h3><p>${esc(out.map(([i, , n]) => info(i, n).n).join(', '))}. Tick them off once you have them.</p></div><button type="button" class="line pop" data-stock>Stock up</button></div>` : ''}
  <div class="simi" id="simi"><h2>Find similar dishes</h2><div class="cards">${similar(r).map(card).join('')}</div>${r.own ? `<button type="button" class="lnk" data-delrecipe style="margin-top:24px">Delete this recipe</button>` : ''}</div></section>`;
  drawIng(r); drawStep();
}
function drawIng(r) { const use = r.steps[step].use || []; $('.ingbelt').innerHTML = r.ing.map(([i, q, n]) => { const f = info(i, n), g = got(i); return `<div class="${g ? '' : 'lack'} ${use.includes(i) ? 'now' : ''}">${pic(f)}<span class="strip">${esc(n || f.n)}</span><small class="${g ? '' : 'lackt'}">${esc(q)}${g ? '' : (q ? ', ' : '') + 'missing'}</small></div>`; }).join(''); }
const tkey = () => cur + ':' + step;
function drawStep() {
  const r = recipe(cur), s = r.steps[step], end = step === r.steps.length - 1, alts = (r.alts || []).filter(a => a.step === step);
  $('#stepbox').innerHTML = `<div class="pips" role="group" aria-label="Steps">${r.steps.map((x, i) => `<button type="button" data-step="${i}" class="${i <= step ? 'on' : ''}" ${i === step ? 'aria-current="step"' : ''} aria-label="Step ${i + 1}, ${esc(x.h)}"></button>`).join('')}</div>
  <div class="stepgrid"><p class="num rough" aria-hidden="true">${step + 1}</p><div class="steptxt"><span class="mo">Step ${step + 1} of ${r.steps.length}</span><h2>${esc(s.h)}</h2><p>${esc(s.t)}</p><div class="btns">${s.min ? '<button type="button" class="lime pop" data-t="go" style="min-width:190px"></button><button type="button" class="line" data-t="plus">+1 min</button>' : ''}${end ? `<button type="button" class="${s.min ? 'line' : 'lime'} pop" data-done>${marks(cur).tried ? 'Cooked again' : 'I cooked it'}</button>` : `<button type="button" class="${s.min ? 'line' : 'lime'} pop" data-step="${step + 1}">Next step</button>`}</div></div>
  <div class="side">${s.min ? dial() : `<div class="useb">${(s.use || []).slice(0, 4).map(i => pic(info(i, r.ing.find(x => x[0] === i)?.[2]))).join('')}</div>`}</div></div>
  ${alts.map(a => `<div class="alt"><div><h3>${esc(a.h)}</h3><p>${esc(a.t)}${r.src?.[a.src] ? `</p><p>${reel(r.src[a.src], 'Watch ' + esc(r.src[a.src][0]), 'lnk')}` : ''}</p></div></div>`).join('')}`;
  tick();
}
function dial() {
  let k = '', n = ''; for (let i = 0; i < 60; i++) k += `<line x1="200" y1="${i % 5 ? 26 : 22}" x2="200" y2="${i % 5 ? 36 : 46}" stroke="#1D1A18" stroke-width="${i % 5 ? 2 : 4}" transform="rotate(${i * 6} 200 200)"/>`;
  for (let i = 0; i < 12; i += 3) { const a = i * Math.PI / 6; n += `<text x="${200 + 128 * Math.sin(a)}" y="${210 - 128 * Math.cos(a)}" text-anchor="middle" font-family="Anton" font-size="27">${i * 5 || 60}</text>`; }
  return `<div class="dial"><svg viewBox="0 0 400 400" aria-hidden="true"><path id="wedge" fill="#B2301F"/>${k}${n}<g id="hand"><path d="M200 236L200 62" stroke="#1D1A18" stroke-width="5" stroke-linecap="round"/><circle cx="200" cy="200" r="17"/><circle cx="200" cy="200" r="6" fill="#DDA62A"/></g></svg><output id="left" role="timer"></output></div>`;
}
/* timers keep running while you look at other pages */
const timers = {}; let ac = null;
const leftOf = t => t.end ? Math.max(0, (t.end - Date.now()) / 1000) : t.left;
const mmss = s => { s = Math.ceil(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function ding() { if (!ac) return; [0, .28, .56, 1.2, 1.48, 1.76].forEach(d => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + d; o.frequency.value = 1320; o.connect(g).connect(ac.destination); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.28, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .26); o.start(t); o.stop(t + .3); }); }
function tick() {
  for (const k in timers) { const t = timers[k]; if (t.end && !t.up && t.end <= Date.now()) { t.up = true; ding(); toast('Time is up: ' + t.h); } }
  const box = $('#timers'), live = Object.entries(timers).filter(([k, t]) => t.end && !(view === 'recipe' && k === tkey() && !t.up)), key = live.map(([k, t]) => k + t.up).join();
  if (box.dataset.k !== key) { box.dataset.k = key; box.innerHTML = live.map(([k, t]) => `<button type="button" class="tchip ${t.up ? 'up' : ''}" data-k="${esc(k)}"></button>`).join(''); }
  live.forEach(([k, t], i) => { box.children[i].textContent = t.up ? `${t.h}: done` : `${t.h} ${mmss(leftOf(t))}`; });
  if (view !== 'recipe' || !$('#left')) return;
  const s = recipe(cur).steps[step], t = timers[tkey()], left = t ? leftOf(t) : s.min * 60, a = Math.min(left / 60, 59.99) * 6, p = a * Math.PI / 180;
  $('#left').textContent = mmss(left); $('#hand').setAttribute('transform', `rotate(${a} 200 200)`);
  $('#wedge').setAttribute('d', `M200 200L200 100A100 100 0 ${a > 180 ? 1 : 0} 1 ${200 + 100 * Math.sin(p)} ${200 - 100 * Math.cos(p)}Z`);
  $('[data-t=go]').textContent = !t ? `Start ${mmss(left)}` : t.up ? 'Again' : t.end ? 'Pause' : 'Carry on';
}
setInterval(tick, 250);
$('#timers').addEventListener('click', e => { const k = e.target.dataset.k; if (!k) return; const i = k.lastIndexOf(':'); if (timers[k].up) delete timers[k]; cur = k.slice(0, i); step = +k.slice(i + 1); if (view === 'recipe' && location.hash === '#recipe-' + cur) drawRecipe(); else { keepStep = true; location.hash = 'recipe-' + cur; } setTimeout(() => $('#stepbox')?.scrollIntoView({ block: 'center' }), 50); tick(); });
let keepStep = false;
$('#recipe').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return; const d = t.dataset, r = recipe(cur);
  if (d.mark) { const m = mark(cur, d.mark); drawRecipe(); if (m[d.mark]) toast(d.mark === 'tried' ? 'Stamped: tried it' : 'On your Want to try list'); $(`[data-mark=${d.mark}]`).focus({ preventScroll: true }); }
  else if ('stock' in d) stockPanel();
  else if (d.step) { step = +d.step; drawStep(); drawIng(r); }
  else if ('done' in d) { if (!marks(cur).tried) mark(cur, 'tried'); drawRecipe(); toast('Stamped: tried it. Well done.'); }
  else if ('delrecipe' in d) { if (d.sure) { put('r-' + cur, null); toast(r.name + ' is deleted'); location.hash = 'recipes'; } else { d.sure = 1; t.textContent = 'Really delete it? Tap again'; } }
  else if (d.t) {
    try { ac ||= new AudioContext(); ac.resume(); } catch {}
    const s = r.steps[step], k = tkey(); let x = timers[k];
    if (d.t === 'plus') { if (!x || x.up) x = timers[k] = { h: s.h, left: x ? 0 : s.min * 60 }; if (x.end) x.end += 6e4; else x.left += 60; }
    else if (!x || x.up) timers[k] = { h: s.h, end: Date.now() + s.min * 6e4 };
    else if (x.end) { x.left = leftOf(x); x.end = 0; } else { x.end = Date.now() + x.left * 1000; }
    tick();
  }
});

/* ================= adding your own ================= */
let draftPhoto = null;
function drawAdd() {
  if ($('#rform')) return;
  $('#add').innerHTML = `<div class="wrap"><header class="top"><h1 class="rough">Add yours</h1></header><form id="rform" class="sheet">
  ${caps.think ? `<div class="field wide"><label for="dump">Just tell me how you make it</label><textarea id="dump" rows="4" placeholder="So first I fry an onion, then two cups of rice go in..."></textarea><div class="btns" style="margin-top:10px">${caps.hear ? `<button type="button" class="line mic" data-dictate="dump">${MIC} Say it</button>` : ''}<button type="button" class="lime" data-tidy>Turn it into a recipe</button><span id="tidymsg" role="status"></span></div></div>` : ''}
  <div class="field wide"><label for="rname">Name of the dish</label><input id="rname" maxlength="50" autocomplete="off"></div>
  <div class="wide three"><div class="field"><label for="rtime">Minutes</label><input id="rtime" type="number" inputmode="numeric" min="1" max="1440"></div><div class="field"><label for="rserves">Serves</label><input id="rserves" type="number" inputmode="numeric" min="1" max="50"></div><div class="field"><label for="rcui">Cuisine</label><input id="rcui" list="cuis" maxlength="30"><datalist id="cuis">${[...new Set(recipes().map(r => r.cui))].map(c => `<option value="${esc(c)}">`).join('')}</datalist></div></div>
  <div class="field"><label for="ring2">Ingredients, one on each line</label><textarea id="ring2" rows="8" placeholder="2 red onions&#10;400 g tomatoes&#10;1 tsp cumin"></textarea></div>
  <div class="field"><label for="rsteps">Steps, one on each line</label><textarea id="rsteps" rows="8" placeholder="Soften the onions for 8 minutes&#10;Add the tomatoes and simmer for 10 minutes"></textarea><small>Write the minutes in a step and it gets a timer.</small></div>
  <div class="field wide"><label for="rreel">Reel it came from, if there is one</label><input id="rreel" inputmode="url" autocomplete="off" placeholder="https://www.instagram.com/reel/..."></div>
  ${caps.keep ? `<div class="field wide"><span class="lab">Your photo</span><label class="line" for="rphoto" style="display:inline-flex;font-size:18px">${CAM} Choose a photo</label><input type="file" id="rphoto" accept="image/*" class="sr"><img class="thumb" id="rthumb" alt="Your photo" hidden><small>It is cropped and printed in the same poster colours as the rest.</small></div>` : ''}
  <div class="wide btns"><button class="lime pop">Put it on the wall</button><span id="rmsg" role="alert"></span></div></form></div>`;
}
const minutes = t => { const m = t.match(/(\d+)(?:\s*(?:-|to)\s*\d+)?\s*(hours?|hrs?|h\b|minutes?|mins?|m\b)/i); return m ? Math.min(600, +m[1] * (/^h/i.test(m[2]) ? 60 : 1)) : 0; };
function parseIng(line) {
  const m = line.match(/^((?:about |a |an |one |two |three |half |\d|[¼½¾⅓⅔])[\d\s./¼½¾⅓⅔-]*(?:(?:kg|g|ml|l|tsp|tbsp|teaspoons?|tablespoons?|cups?|cloves?|tins?|cans?|pinch|handful|bunch|slices?)\b)?(?: of)?)\s*(.+)$/i);
  const q = m ? m[1].replace(/ of$/, '').trim() : '', n = (m ? m[2] : line).trim(), id = recognise(n);
  return [id || 'x-' + slug(n), q, n[0].toUpperCase() + n.slice(1, 40)];
}
$('#add').addEventListener('submit', async e => {
  e.preventDefault(); const v = i => $('#' + i).value.trim(), lines = i => v(i).split('\n').map(x => x.trim()).filter(Boolean), msg = $('#rmsg');
  const name = v('rname'), ing = lines('ring2'), st = lines('rsteps');
  if (!name || !ing.length || !st.length) { msg.textContent = 'It needs a name, one ingredient and one step.'; $(!name ? '#rname' : !ing.length ? '#ring2' : '#rsteps').focus(); return; }
  const link = reelUrl(v('rreel')); if (v('rreel') && !link) { msg.textContent = 'That is not an Instagram reel link. Paste one, or leave it empty.'; $('#rreel').focus(); return; }
  const list = []; ing.slice(0, 40).map(parseIng).forEach(x => { if (!list.some(y => y[0] === x[0])) list.push(x); });
  const steps = st.slice(0, 40).map(t => { const c = t.indexOf(':'), low = t.toLowerCase(), h = c > 2 && c < 40 ? t.slice(0, c) : t.split(/\s+/).slice(0, 4).join(' ').replace(/[,.;]$/, ''), min = minutes(t), use = list.filter(([i, , n]) => low.includes((INGREDIENTS[i]?.words.split(',')[0] || n).toLowerCase().replace(/s$/, ''))).map(x => x[0]); return { h, t: c > 2 && c < 40 ? t.slice(c + 1).trim() : t, ...(min ? { min } : {}), use }; });
  const r = { name, title: name.split(/\s+/).length > 1 ? wrapTitle(name) : [name], cui: v('rcui') || 'Mine', time: clamp(1, +v('rtime') || steps.reduce((a, s) => a + (s.min || 3), 0), 1440), serves: +v('rserves') || 2, ing: list, steps, alts: [], src: link ? [['the reel', '', link]] : [] };
  if (draftPhoto) { msg.textContent = 'Saving the photo'; try { const a = await caps.keep.upload(draftPhoto); r.asset = a.id; } catch (x) { msg.textContent = 'The photo did not save: ' + (x.message || 'try a smaller one') + ' The recipe is still here.'; draftPhoto = null; return; } }
  const id = slug(name) + '-' + Date.now().toString(36).slice(-4); put('r-' + id, r); draftPhoto = null; $('#add').innerHTML = ''; location.hash = 'recipe-' + id; toast(name + ' is on the wall');
});
function wrapTitle(n) { const w = n.split(/\s+/), k = Math.min(3, w.length), o = Array(k).fill(''); const goal = n.length / k; let i = 0; w.forEach(x => { if (o[i] && o[i].length + x.length / 2 > goal && i < k - 1) i++; o[i] += (o[i] ? ' ' : '') + x; }); return o.filter(Boolean); }
$('#add').addEventListener('change', async e => { if (e.target.id !== 'rphoto' || !e.target.files[0]) return; try { draftPhoto = await printed(e.target.files[0]); const i = $('#rthumb'); i.src = URL.createObjectURL(draftPhoto); i.hidden = false; } catch { $('#rmsg').textContent = 'That picture would not open. Try a JPEG or PNG.'; } });
$('#add').addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.dictate) dictate(t, $('#' + t.dataset.dictate));
  if ('tidy' in t.dataset) {
    const txt = $('#dump').value.trim(), msg = $('#tidymsg'); if (!txt) { msg.textContent = 'Tell me something first.'; return; }
    t.disabled = true; msg.textContent = 'Reading it...';
    try {
      const r = await caps.think.json(`Turn this spoken or typed home recipe into JSON: {"name":string,"minutes":number,"serves":number,"cuisine":string,"ingredients":[string],"steps":[string]}. Each ingredient is "quantity name" in metric where given. Each step is "Short heading: full instruction" and states its minutes as "N minutes" when timed. Keep the cook's own amounts, never invent quantities that were not given. Recipe:\n<recipe>${txt.slice(0, 6000)}</recipe>`);
      $('#rname').value = String(r.name || '').slice(0, 50); $('#rtime').value = +r.minutes || ''; $('#rserves').value = +r.serves || ''; $('#rcui').value = String(r.cuisine || '').slice(0, 30);
      $('#ring2').value = (r.ingredients || []).join('\n'); $('#rsteps').value = (r.steps || []).join('\n'); msg.textContent = 'Done. Check it below, then put it on the wall.';
    } catch (x) { msg.textContent = x?.code === 'rate_limited' ? 'Too many asks just now. Try again in a minute.' : 'That did not work. You can fill it in below.'; }
    t.disabled = false;
  }
});
/* one look for every photo: square, warm, a little faded, with the poster's dots over it */
async function printed(f) {
  const b = await createImageBitmap(f), q = Math.min(b.width, b.height), n = 1000, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = n;
  g.filter = 'contrast(1.14) saturate(1.12) sepia(.16) brightness(1.03)'; g.drawImage(b, (b.width - q) / 2, (b.height - q) / 2, q, q, 0, 0, n, n); g.filter = 'none';
  const d = document.createElement('canvas'), k = d.getContext('2d'); d.width = d.height = 10; k.fillStyle = '#1D1A18'; for (const [x, y] of [[2.5, 2.5], [7.5, 7.5]]) { k.beginPath(); k.arc(x, y, 1.7, 0, 7); k.fill(); }
  g.globalCompositeOperation = 'soft-light'; g.globalAlpha = .55; g.fillStyle = g.createPattern(d, 'repeat'); g.fillRect(0, 0, n, n);
  g.globalCompositeOperation = 'multiply'; g.globalAlpha = .22; g.fillStyle = '#EADFC8'; g.fillRect(0, 0, n, n);
  return new Promise((y, x) => c.toBlob(z => z ? y(z) : x(new Error()), 'image/jpeg', .88));
}
async function shrink(f, max) { const b = await createImageBitmap(f), k = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = b.width * k; c.height = b.height * k; c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return new Promise((y, n) => c.toBlob(x => x ? y(x) : n(new Error()), 'image/jpeg', .86)); }

/* ================= talking and showing ================= */
const caps = { think: null, see: false, hear: null, keep: null, say: null };
let talking = null;
async function dictate(btn, box, done) {
  const d = caps.hear; if (!d) return;
  if (talking) { const t = talking; await d.stop().catch(() => {}); t.end(); return; }
  const start = box.value ? box.value + ' ' : ''; let text = '';
  const offs = [d.onPartial(({ text: p }) => { box.value = start + text + p; }), d.onFinal(({ text: p }) => { text += p + ' '; box.value = start + text; }), d.onState(({ state }) => { if (state === 'idle') mine.end(); })];
  const mine = talking = { end() { if (talking !== mine) return; talking = null; btn.classList.remove('on'); offs.forEach(f => { if (typeof f === 'function') f(); }); if (done && box.value.trim()) done(); } };
  btn.classList.add('on');
  d.start().catch(x => { talking = null; btn.classList.remove('on'); offs.forEach(f => typeof f === 'function' && f()); toast(x?.code === 'not_granted' ? 'No microphone, so type it instead' : 'The microphone did not start. Try again.'); });
}
/* ---- one conversation, whether it is spoken or typed ---- */
let talk = [], abort = null, snap = null;
const loadTalk = () => { talk = (get('c-now')?.m || []).map(m => ({ ...m })); if ($('#log')) drawLog(); if (live.on) drawLive(); };
const keepTalk = () => put('c-now', { m: talk.filter(m => !m.busy && !m.bad).slice(-40).map(({ role, content }) => ({ role, content: content.slice(0, 1500) })) });
const SUGG = ['What can I cook in 20 minutes?', 'I just bought lemons and honey', 'What should I use up first?'];
function askPanel() {
  panel(`<div id="chat"><h2 id="ptitle">Ask the kitchen</h2><button type="button" class="line goon" data-golive>${MIC} Back to live</button><div id="log" aria-live="polite"></div><form id="ask" class="say"><input id="q" autocomplete="off" placeholder="Ask or tell it something" aria-label="Your message"><button class="lime">Send</button></form></div>`);
  drawLog(); if (innerWidth > 820) $('#q').focus({ preventScroll: true });
}
function drawLog() {
  const l = $('#log'); if (!l) return;
  l.innerHTML = talk.length ? talk.map(m => `<p class="msg ${m.role === 'user' ? 'me' : ''}">${esc(m.content || 'Thinking...')}</p>`).join('') + (abort ? '' : '<button type="button" class="lnk" data-fresh>Start a fresh chat</button>')
    : `<p style="margin:0 0 14px">It knows your pantry and your recipes, and it can stock, star and open things for you.</p><div class="sugg">${SUGG.map(t => `<button type="button" data-sug="1">${t}</button>`).join('')}</div>`;
  l.lastElementChild.scrollIntoView({ block: 'end' });
}
const S = (p, need) => ({ type: 'object', properties: p, required: need || Object.keys(p) }), str = { type: 'string' }, arr = { type: 'array', items: str };
const need = id => { const r = recipe(String(id)); if (!r) throw new Error('No recipe with that id'); return r; };
const TOOLS = [
  { name: 'add_to_pantry', description: 'Put ingredients in stock, or change the date of one already there. use_by is YYYY-MM-DD and only when the cook gave or showed a date.', inputSchema: S({ items: { type: 'array', items: S({ name: str, use_by: str, aisle: { type: 'string', enum: AISLES.map(a => a[0]) } }, ['name']) } }), execute: ({ items }) => 'In stock now: ' + (items || []).slice(0, 20).map(x => { const i = stockUp(String(x.name || ''), x.use_by, x.aisle); return i ? info(i).n + (useBy(i) ? ' until ' + useBy(i) : '') : 'one without a name was skipped'; }).join(', ') },
  { name: 'used_up', description: 'Mark ingredients as run out', inputSchema: S({ names: arr }), execute: ({ names }) => names.map(n => { const i = recognise(String(n)); if (!i) return n + ': not known'; setHave(i, false); return info(i).n + ': out'; }).join(', ') },
  { name: 'put_on_tray', description: 'Put in-stock ingredients on the tray, seven at most', inputSchema: S({ names: arr }), execute: ({ names }) => { if (landed) clearTray(); names.forEach(n => { const i = recognise(String(n)); if (i && have(i) && !tray.includes(i) && tray.length < 7) tray.push(i); }); return 'On the tray: ' + tray.map(i => info(i).n).join(', '); } },
  { name: 'open_recipe', description: 'Open a recipe page by its id', inputSchema: S({ id: str }), execute: ({ id }) => { const r = need(id); aside(); location.hash = 'recipe-' + r.id; return 'Opened ' + r.name; } },
  { name: 'open_page', description: 'Show a page: tray, recipes or pantry', inputSchema: S({ page: { type: 'string', enum: ['tray', 'recipes', 'pantry'] } }), execute: ({ page }) => { if (!['tray', 'recipes', 'pantry'].includes(page)) throw new Error('No such page'); aside(); location.hash = page; return 'Showing ' + page; } },
  { name: 'cook_step', description: 'On an open recipe, go to a step by its number, counted from 1. Returns the step.', inputSchema: S({ step: { type: 'integer' } }), execute: ({ step: n }) => { const r = view === 'recipe' && recipe(cur); if (!r) throw new Error('No recipe is open'); step = clamp(0, Math.round(Number(n)) - 1 || 0, r.steps.length - 1); aside(); drawStep(); drawIng(r); $('#stepbox').scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' }); return `Step ${step + 1}: ${r.steps[step].h}. ${r.steps[step].t}`; } },
  { name: 'start_timer', description: 'Start the timer of the step that is showing', execute: () => { const x = view === 'recipe' && recipe(cur)?.steps[step]; if (!x?.min) throw new Error('This step has no timer'); timers[tkey()] = { h: x.h, end: Date.now() + x.min * 6e4 }; tick(); return `${x.min} minutes started for ${x.h}`; } },
  { name: 'mark_recipe', description: 'Turn on star, want or tried for a recipe. The star is separate from the other two.', inputSchema: S({ id: str, as: { type: 'string', enum: ['star', 'want', 'tried'] } }), execute: ({ id, as }) => { const r = need(id); if (!['star', 'want', 'tried'].includes(as)) throw new Error('Unknown mark'); if (!marks(r.id)[as]) mark(r.id, as); return r.name + ' marked ' + as; } },
];
const aside = () => { if (live.on) { live.mini = true; drawLive(); } };       // live steps aside when there is something to see
async function askKitchen(q, spoken) {
  q = q.trim(); if (!q || abort || !caps.think) return null;
  const shot = snap || await grab(); snap = null; if ($('#q')) $('#q').value = '';
  const a = { role: 'assistant', content: '', busy: true }; talk.push({ role: 'user', content: q }, a);
  const mine = abort = new AbortController(), paint = () => { drawLog(); drawLive(); }; paint();
  const rl = recipes().slice(0, 60).map(r => ({ id: r.id, name: r.name, cuisine: r.cui, minutes: r.time, missing: lacking(r).map(([i, , n]) => info(i, n).n), ...marks(r.id) }));
  const sys = `You are the voice of Belt & Bowl, a playful personal cookbook. ${spoken ? 'Your answer is read aloud: one or two short spoken sentences.' : 'Answer in one to three short plain sentences.'} No markdown. Use the tools when the cook wants something done; only say it is done if the tool succeeded. Suggest from their recipes first, and favour what runs out soonest. Never suggest eating something past a use-by date. Be accurate about food safety.\nToday is ${day()}.\nIn stock: ${stock().map(i => info(i).n + (useBy(i) ? ` (date ${useBy(i)})` : '')).join(', ')}.\nRecipes: ${JSON.stringify(rl)}.\nOn screen: ${view === 'recipe' && recipe(cur) ? 'the recipe ' + recipe(cur).name + ', step ' + (step + 1) + ' of ' + recipe(cur).steps.length + ': ' + recipe(cur).steps[step].t : view}.${shot ? '\nA photo from the cook comes with the last message.' : ''}`;
  let said = null;
  try {
    const past = talk.slice(0, -1).filter(m => m.content && !m.bad).slice(-14).map(({ role, content }) => ({ role, content }));
    const r = await caps.think([{ role: 'user', content: sys + '\n\nThe conversation follows.' }, { role: 'assistant', content: 'Ready.' }, ...past], { tools: TOOLS, signal: mine.signal, ...(spoken ? { effort: 'low' } : {}), ...(shot ? { images: [shot] } : {}), onText: ({ text }) => { a.content = text; paint(); } });
    a.content = said = r.text || 'Done.';
  } catch (x) { a.bad = true; a.content = x?.code === 'cancelled' ? 'Stopped.' : x?.code === 'rate_limited' ? 'Too many asks just now. Try again in a minute.' : x?.code === 'not_granted' ? 'I need your permission to answer. Ask again to allow it.' : 'I lost that one. Try again.'; }
  delete a.busy; if (abort === mine) abort = null; if (talk.includes(a)) keepTalk(); paint(); refresh();
  if (!spoken && live.on && live.state === 'think') answer(said);      // typed, then switched to live before it came back
  return said;
}

/* ---- live: listen, think, answer, listen again ---- */
const live = { on: false, mini: false, state: 'idle', heard: '', done: '', items: [], turn: 0, cam: null, wait: 0, offs: [] };
const SAY = { idle: ['Tap', 'to talk'], listen: ['I am', 'all ears'], think: ['On', 'it'], speak: ['So', 'listen'], deaf: ['No mic', 'here'] };
function openLive() {
  if (!caps.think) return;
  if (!$('#panel').hidden) shut();
  if (!live.on) { live.back = document.activeElement; live.on = true; live.items = stock().filter(i => i !== 'tin').sort(() => Math.random() - .5).slice(0, 16); live.spin = 0; }
  live.mini = false; live.state = 'idle'; $('#live').hidden = false; $('#live').innerHTML = ''; drawLive(); $('#live [data-l=mic]')?.focus({ preventScroll: true });
  if (abort) { live.state = 'think'; drawLive(); } else listen();
}
function closeLive() {
  live.on = live.mini = false; live.turn++; clearTimeout(live.wait); hush(); stopCam(); caps.say?.stop?.();
  $('#live').hidden = true; $('#live').innerHTML = ''; document.body.classList.remove('talking'); if (live.back?.isConnected) live.back.focus({ preventScroll: true });
}
function hush() { live.offs.forEach(f => typeof f === 'function' && f()); live.offs = []; if (live.state === 'listen') caps.hear?.stop().catch(() => {}); }
function setLive(x) { live.state = x; drawLive(); }
function listen() {
  const d = caps.hear, mine = ++live.turn; if (!d) return setLive('deaf');
  live.offs.forEach(f => typeof f === 'function' && f()); live.heard = live.done = '';
  const soon = ms => { clearTimeout(live.wait); live.wait = setTimeout(() => mine === live.turn && send(), ms); };
  live.offs = [
    d.onPartial(({ text }) => { if (mine !== live.turn) return; live.heard = live.done + text; drawLive(); soon(2400); }),
    d.onFinal(({ text }) => { if (mine !== live.turn) return; live.done += text.trim() + ' '; live.heard = live.done; drawLive(); soon(1300); }),
    d.onState(({ state }) => { if (state !== 'idle' || mine !== live.turn || live.state !== 'listen') return; if (live.heard.trim()) send(true); else { live.turn++; setLive('idle'); } }),
  ];
  setLive('listen');
  d.start().catch(x => { if (mine !== live.turn) return; live.turn++; setLive(x?.code === 'not_granted' ? 'deaf' : 'idle'); });
}
async function send(stopped) {
  clearTimeout(live.wait); const mine = live.turn;
  if (!stopped) await caps.hear.stop().catch(() => {});               // brings in the last words
  if (mine !== live.turn || !live.on) return;
  const q = live.heard.trim(); live.turn++; hush(); if (!q) return setLive('idle');
  setLive('think'); const t = live.turn, said = await askKitchen(q, true);
  if (live.on && t === live.turn) answer(said);
}
async function answer(said) {
  if (!said) return setLive('idle');
  const t = live.turn;
  setLive('speak');
  try { if (caps.say) await caps.say.speak(said.slice(0, 2000)); else await new Promise(r => setTimeout(r, 1500 + said.length * 45)); } catch {}
  if (live.on && t === live.turn && live.state === 'speak') listen();
}
function micTap() {
  if (live.state === 'listen') return live.heard.trim() ? send() : (live.turn++, hush(), setLive('idle'));
  if (live.state === 'think') { live.turn++; abort?.abort(); return setLive('idle'); }
  if (live.state === 'speak') { live.turn++; caps.say?.stop?.(); }
  listen();
}
function drawLive() {
  const el = $('#live'); if (!live.on) return;
  document.body.classList.toggle('talking', live.mini);
  if (!el.firstChild) el.innerHTML = `<div class="lstage" aria-hidden="true"><div class="lring"><img src="img/ring1.webp" alt=""></div>${live.items.map(i => `<div class="lb">${pic(info(i))}</div>`).join('')}</div>
    <button type="button" class="dark ltop" data-l="mini">Shrink</button><button type="button" class="dark ltop end" data-l="close" aria-label="End live">End</button>
    <div class="lcard"><h2 class="rough" id="ltitle"></h2><p id="lme"></p><p id="lsay" aria-live="polite"></p></div><video id="lcam" muted playsinline hidden></video><img id="lsnap" alt="Your photo" hidden>
    <div class="lbar"><button type="button" class="lbtn" data-l="cam">${CAM}<span>Show it</span></button><button type="button" class="lmic" data-l="mic">${MIC}</button><button type="button" class="lbtn" data-l="chat">${TALK}<span>Type</span></button></div>`;
  el.className = 'is-' + live.state + (live.mini ? ' mini' : '');
  const lastA = talk.at(-1)?.role === 'assistant' ? talk.at(-1) : null, lastQ = talk.filter(m => m.role === 'user').at(-1);
  $('#ltitle').innerHTML = SAY[live.state].join('<br>');
  const hearing = live.state === 'listen' && live.heard.trim();
  $('#lme').textContent = hearing ? live.heard : live.state === 'deaf' ? 'The microphone is not available here. Tap Type and carry on in writing.' : lastQ?.content || '';
  $('#lsay').textContent = hearing || live.state === 'deaf' ? '' : lastA ? lastA.content || 'Thinking...' : 'Ask what to cook, tell me what you bought, or say next step.';
  el.querySelector('[data-l=mic]').setAttribute('aria-label', { listen: 'Finish talking', think: 'Stop', speak: 'Interrupt', idle: 'Talk', deaf: 'Try the microphone' }[live.state]);
  el.querySelector('[data-l=cam]').classList.toggle('on', !!(live.cam || snap)); el.querySelector('[data-l=cam]').hidden = !caps.see;
  $('#lsnap').hidden = !snap;
}
function turnLive(dt) {
  if (live.mini || document.hidden) return;
  const el = $('#live'), bs = el.querySelectorAll('.lb'), w = innerWidth, h = innerHeight, D = Math.max(620, Math.min(h * 1.42, w * 1.9)), r = .8 * D / 2.06, cx = w / 2, cy = h * .44, b = D * .098;
  live.v = (live.v || 0) + (({ think: 120, speak: 26, listen: live.heard ? 34 : 10 }[live.state] || 5) - (live.v || 0)) * Math.min(1, dt * 2.4); live.spin += (calm ? 0 : live.v) * dt;
  const ring = el.querySelector('.lring'); if (!ring) return; ring.style.cssText = `width:${D}px;height:${D}px;left:${cx - D / 2}px;top:${cy - D / 2}px`; ring.firstChild.style.transform = `rotate(${live.spin}deg)`;
  bs.forEach((x, i) => { const a = (i * 360 / bs.length + live.spin) * Math.PI / 180, k = live.state === 'speak' && !calm ? 1 + .09 * Math.sin(performance.now() / 130 + i * 1.3) : 1; x.style.setProperty('--b', b + 'px'); x.style.transform = `translate(${cx + r * Math.cos(a) - b / 2}px,${cy + r * Math.sin(a) - b / 2}px) scale(${k})`; });
}
$('#live').addEventListener('click', e => {
  const t = e.target.closest('button')?.dataset.l, card = e.target.closest('.lcard');
  if (live.mini && (card || t === 'mini')) { live.mini = false; return drawLive(); }
  if (t === 'close') closeLive(); else if (t === 'mini') { live.mini = true; drawLive(); } else if (t === 'mic') micTap();
  else if (t === 'chat') { closeLive(); askPanel(); } else if (t === 'cam') liveCam();
});
addEventListener('keydown', e => { if (e.key === 'Escape' && live.on && $('#panel').hidden) { if (live.mini) closeLive(); else { live.mini = true; drawLive(); } } });
/* the camera stays on your screen; one frame goes along with each thing you say */
async function liveCam() {
  if (live.cam) { stopCam(); return drawLive(); }
  if (snap) { snap = null; return drawLive(); }
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); if (!live.on) return s.getTracks().forEach(t => t.stop());
    live.cam = s; const v = $('#lcam'); v.srcObject = s; v.hidden = false; await v.play().catch(() => {}); drawLive();
  } catch { toast('No live camera here, so pick a photo instead'); $('#one').click(); }
}
function stopCam() { live.cam?.getTracks().forEach(t => t.stop()); live.cam = null; const v = $('#lcam'); if (v) { v.srcObject = null; v.hidden = true; } }
async function grab() {
  const v = $('#lcam'); if (!live.cam || !v?.videoWidth) return null;
  const c = document.createElement('canvas'), k = Math.min(1, 1100 / v.videoWidth); c.width = v.videoWidth * k; c.height = v.videoHeight * k; c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  return new Promise(y => c.toBlob(y, 'image/jpeg', .84));
}
$('#one').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { snap = await shrink(f, 1400); if (live.on) { $('#lsnap').src = URL.createObjectURL(snap); drawLive(); } toast('Got it. Now ask about it.'); } catch { toast('That picture would not open'); } });

/* ---- shopping by photo: several things, some with a close-up of their date ---- */
let shots = [], found = null;
function photoPanel(msg = '') {
  const max = caps.see || 8;
  panel(`<h2 id="ptitle">Snap your shopping</h2><p style="margin:0">Take a picture of each thing. If the date is hard to read, add a close-up of it too. I work out which date belongs to what.</p>
    ${shots.length ? `<div class="shots">${shots.map((x, i) => `<figure><img src="${x.url}" alt="Photo ${i + 1}"><button type="button" data-unshot="${i}" aria-label="Remove photo ${i + 1}">&#215;</button></figure>`).join('')}</div>` : ''}
    <div class="btns" style="margin-top:16px">${shots.length < max ? `<button type="button" class="${shots.length ? 'line' : 'lime'}" data-pick>${CAM} ${shots.length ? 'Add more' : 'Take or choose photos'}</button>` : ''}${shots.length ? `<button type="button" class="lime" data-read>Read ${shots.length === 1 ? 'it' : `all ${shots.length}`}</button>` : ''}</div><p id="shotmsg" role="status">${esc(msg)}</p>`, refresh);
}
$('#shots').addEventListener('change', async e => {
  const fs = [...e.target.files]; e.target.value = ''; if (!fs.length) return; const room = (caps.see || 8) - shots.length; let bad = 0;
  for (const f of fs.slice(0, room)) { try { const blob = await shrink(f, 1600); shots.push({ blob, url: URL.createObjectURL(blob) }); } catch { bad++; } }
  photoPanel(bad ? `${bad} would not open. Try JPEG or PNG.` : fs.length > room ? `Only ${caps.see || 8} at a time, so I kept the first ones.` : '');
});
async function readShots() {
  const mine = shots.slice(); $('#shotmsg').textContent = 'Reading the labels...'; document.querySelectorAll('[data-read],[data-pick],[data-unshot]').forEach(b => { b.disabled = true; });
  try {
    const r = await caps.think.json(`The ${mine.length} attached photos, numbered 1 to ${mine.length} in order, show food someone just bought or has at home. Some photos show a product. Others are only a close-up of a printed date belonging to a product in another photo. One photo can also show several products.
List every distinct food once and pair each date with its product. Use the packaging colour, material, lettering, and the order the photos were taken (a close-up usually comes right after its product).
Reply with only JSON: {"items":[{"name":string,"aisle":one of ${JSON.stringify(AISLES.map(a => a[0]))},"date":"YYYY-MM-DD" or null,"kind":"use by" or "best before" or null,"photo":number,"date_photo":number or null,"sure":boolean}],"loose":[{"date":"YYYY-MM-DD","photo":number}]}
Names are short and generic ("Greek yoghurt", not the brand). Today is ${day()}. Printed dates are day first (05/03/27 is 5 March 2027) unless the label clearly shows otherwise. A month and year alone means the last day of that month. Ignore production and packing dates (P, PROD, MFG). Never guess a date you cannot read: use null. Set "sure" to false when the date or the pairing is doubtful. A date you cannot pair goes in "loose".`, { images: mine.map(x => x.blob), cache: false });
    if (!$('#shotmsg')) return;
    const n = v => Number.isInteger(v) && v >= 1 && v <= mine.length ? v - 1 : null;
    found = { shots: mine, items: (Array.isArray(r?.items) ? r.items : []).slice(0, 40).filter(x => x?.name).map(x => ({ name: String(x.name).slice(0, 40), aisle: AISLE[x.aisle] ? x.aisle : aisleFor(String(x.name)), date: isDay(x.date) ? x.date : '', kind: x.kind === 'use by' || x.kind === 'best before' ? x.kind : '', p: n(x.photo), q: n(x.date_photo), sure: x.sure !== false })), loose: (Array.isArray(r?.loose) ? r.loose : []).filter(x => isDay(x?.date)).slice(0, 12).map(x => ({ date: x.date, p: n(x.photo) })) };
    if (!found.items.length) return photoPanel('I could not make out any food there. Try again with more light, or add it by hand.');
    checkPanel();
  } catch (x) { if ($('#shotmsg')) photoPanel(x?.code === 'rate_limited' ? 'Too many asks just now. Try again in a minute.' : x?.code === 'not_granted' ? 'I need your permission to look at the photos. Tap Read again to allow it.' : 'I could not read those. Try again, or add things by hand.'); }
}
function checkPanel() {
  const im = i => i === null ? '' : `<img src="${found.shots[i].url}" alt="">`;
  panel(`<h2 id="ptitle">Is this right?</h2><p style="margin:0">Fix anything I misread, then put it all away.</p><div id="found">${found.items.map((x, i) => `<div class="got" data-i="${i}"><div class="gp">${im(x.p)}${x.q !== null && x.q !== x.p ? im(x.q) : ''}</div><label class="keepit"><input type="checkbox" checked data-f="on"> Add</label><label class="gn">Name<input data-f="name" value="${esc(x.name)}" maxlength="40"></label><label>Aisle${aisleSelect(x.aisle, 'data-f="aisle"')}</label><label>${x.kind === 'best before' ? 'Best before' : 'Use by'}<input type="date" data-f="date" value="${esc(x.date)}"></label>${x.sure ? '' : '<p class="unsure">Not sure about this date. Please check it.</p>'}</div>`).join('')}</div>
    ${found.loose.map((x, i) => `<div class="got loose"><div class="gp">${im(x.p)}</div><label class="gn">I found ${esc(x.date)} but not what it belongs to<select data-loose="${i}"><option value="">Leave it out</option>${found.items.map((y, k) => `<option value="${k}">${esc(y.name)}</option>`).join('')}</select></label></div>`).join('')}
    <button type="button" class="lime" data-putin style="width:100%;margin-top:18px">Put it all in the pantry</button>`, refresh);
}
$('#panel').addEventListener('change', e => { const l = e.target.dataset.loose; if (l !== undefined && e.target.value !== '') document.querySelector(`.got[data-i="${e.target.value}"] [data-f=date]`).value = found.loose[l].date; });
function putShots() {
  const ids = [...document.querySelectorAll('#found .got')].map(g => { const f = k => g.querySelector(`[data-f=${k}]`); if (!f('on').checked || !f('name').value.trim()) return null; const id = stockUp(f('name').value, f('date').value, f('aisle').value); if (id && info(id).c !== f('aisle').value) put('i-' + id, { ...(INGREDIENTS[id] ? {} : { n: info(id).n }), c: f('aisle').value }); return id; }).filter(Boolean);
  shots.forEach(x => URL.revokeObjectURL(x.url)); shots = []; found = null; shut(); if (view === 'pantry') drawPantry(ids[0]); else location.hash = 'pantry'; toast(ids.length === 1 ? info(ids[0]).n + ' is in the pantry' : ids.length + ' things are in the pantry');
}

/* ================= signing in: the design of it =================
   Nothing typed here is kept or sent. The live site swaps these handlers for real ones. */
let seat = 'door';
const GOOG = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.5c0-1.6-.2-3.1-.4-4.5H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.5z"/><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-7.9-6.2a24 24 0 0 0 0 21.6z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.2C6.5 42.6 14.6 48 24 48z"/></svg>';
const APPL = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M16.7 12.7c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1.9-3.9 2.4-1.7 2.9-.4 7.2 1.2 9.5.8 1.2 1.7 2.4 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8s2.1-1.2 2.9-2.3c.9-1.3 1.3-2.6 1.3-2.7-.1 0-2.5-1-2.5-3.8zM14.3 5.6c.7-.8 1.1-1.9 1-3-1 0-2.1.6-2.8 1.4-.6.7-1.2 1.9-1 2.9 1.1.1 2.2-.5 2.8-1.3z"/></svg>';
const PHON = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/></svg>';
function drawSeat() {
  const D = innerWidth < 900 ? Math.min(innerWidth * 1.15, 560) : Math.min(innerWidth * .62, 900), show = { ing: ['tomato', 'spinach', 'egg', 'blueberry', 'feta', 'orange', 'onion'].map(i => [i, '']) };
  const door = `<h1>Pull up<br>a stool</h1><p>Your pantry, your reels, your recipes.</p><hr class="dash">
    <button type="button" class="way" data-way="Google">${GOOG}Continue with Google</button><button type="button" class="way" data-way="Apple">${APPL}Continue with Apple</button><button type="button" class="way" data-seat="phone">${PHON}Continue with phone</button>
    <div class="or">or</div><form class="mail" data-next="code"><label>Email<input type="email" autocomplete="off" required placeholder="you@example.com"></label><button class="lime">Email me a code</button></form>`;
  const phone = `<h1>Your<br>number</h1><p>We text you a six digit code.</p><hr class="dash"><form class="mail" data-next="code"><label>Phone<input type="tel" autocomplete="off" required minlength="7" placeholder="+971 50 000 0000"></label><button class="lime">Text me a code</button></form><button type="button" class="lnk" data-seat="door">Back</button>`;
  const code = `<h1>Six<br>digits</h1><p>In this preview no code is sent. Any six digits will do.</p><hr class="dash"><form class="mail" data-next="home"><label>Code<input class="code" inputmode="numeric" autocomplete="off" required pattern="[0-9]{6}" maxlength="6" placeholder="000000"></label><button class="lime">Come in</button></form><button type="button" class="lnk" data-seat="door">Use another way</button>`;
  const home = `<div class="wrap seathome"><header class="top"><h1 class="rough">Your kitchen</h1></header><p class="prev">Preview. These switch on with the live site.</p><div class="blocks">
    <section><h2>Your reel inbox</h2><p>Connect a second Instagram account of your own. Any cooking reel you send it from your main account turns into a recipe here.</p><form class="mail" data-inbox><label>Second account<input autocomplete="off" required maxlength="31" pattern="@?[A-Za-z0-9._]+" placeholder="@my.recipe.inbox"></label><button class="lime">Connect Instagram</button></form><small>It has to be a creator or business account, which is free to switch to. Only reels from your main account count, and it never replies to anyone.</small></section>
    <section><h2>Everything you saved</h2><p>Bring in all your saved reels in one go with the file Instagram gives you. Use it as often as you like. Reels that are already here get skipped.</p><button type="button" class="line" data-soon>Choose the Instagram file</button></section>
    <section><h2>Your account</h2><p>Your pantry, stars and recipes stay with your account and nobody else sees them.</p><button type="button" class="line" data-seat="door">Sign out</button></section></div></div>`;
  $('#signin').innerHTML = seat === 'home' ? home : `<div class="seat"><div class="seatpic" aria-hidden="true">${mise(show, D)}</div><div class="slip ticket">${LOGO}<p class="prev">Preview. Nobody is signed in here.</p>${{ door, phone, code }[seat]}</div></div>`;
}
$('#signin').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
  if (d.seat) { seat = d.seat; drawSeat(); scrollTo(0, 0); } else if (d.way) { seat = 'home'; drawSeat(); scrollTo(0, 0); toast(`${d.way} opens here on the live site`); } else if ('soon' in d) toast('This switches on with the live site');
});
$('#signin').addEventListener('submit', e => { e.preventDefault(); const f = e.target; if ('inbox' in f.dataset) return toast('Instagram opens here on the live site'); seat = f.dataset.next; drawSeat(); scrollTo(0, 0); $('#signin input')?.focus({ preventScroll: true }); });

/* ================= getting around ================= */
let view = '';
function drawDock() {
  const on = view === 'recipe' ? 'recipes' : view;
  $('#dock').innerHTML = [['tray', 'Tray'], ['recipes', 'Recipes'], ['pantry', 'Pantry'], ['add', 'Add']].map(([k, n]) => `<a href="#${k}" ${on === k ? 'aria-current="page"' : ''}>${n}</a>`).join('') + (caps.think ? `<button type="button" data-ask aria-label="Talk to the kitchen, live">${MIC}</button>` : '') + (caps.see ? `<button type="button" data-photos aria-label="Add food from photos">${CAM}</button>` : '');
}
$('#dock').addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; if ('ask' in t.dataset) openLive(); else photoPanel(); });
document.addEventListener('click', e => {
  const o = e.target.closest('[data-open]'); if (o?.dataset.open) { shut(); location.hash = 'recipe-' + o.dataset.open; return; }
  if (e.target.closest('[data-noreel]')) return toast('A sample, so there is no reel behind it. Yours open on Instagram.');
  const s = e.target.closest('[data-star]'); if (s) { const m = mark(s.dataset.star, 'star'); document.querySelectorAll(`[data-star="${CSS.escape(s.dataset.star)}"]`).forEach(b => b.setAttribute('aria-pressed', !!m.star)); toast(m.star ? 'Starred' : 'Star taken off'); if (view === 'recipes') { const y = scrollY; drawRecipes(); scrollTo(0, y); $(`[data-star="${CSS.escape(s.dataset.star)}"]`)?.focus({ preventScroll: true }); } }
});
function go() {
  const h = decodeURIComponent(location.hash.slice(1)), was = view;
  view = h.startsWith('recipe-') ? 'recipe' : ['pantry', 'recipes', 'add', 'signin'].includes(h) ? h : 'tray';
  for (const v of ['tray', 'pantry', 'recipes', 'recipe', 'add', 'signin']) $('#' + v).hidden = v !== view;
  if (was === 'pantry' && view !== 'pantry') resetPantry();
  if (view === 'recipe') { const id = h.slice(7); if (!keepStep && id !== cur) step = 0; keepStep = false; cur = id; drawRecipe(); }
  if (view === 'recipes') drawRecipes(); if (view === 'add') drawAdd();
  if (view === 'signin') drawSeat(); $('#me').hidden = view === 'signin';
  if (view === 'tray') drawHome();
  if (view === 'pantry') { drawPantry(); swing(true); }
  drawDock(); tick(); scrollTo(0, 0);
}
function refresh() {                                     // something changed underneath the current page
  if (view === 'tray' && !whip) drawHome(); if (view === 'pantry') drawPantry();
  if (view === 'recipes') { if (document.activeElement?.id === 'find') drawWall(); else drawRecipes(); }
  if (view === 'recipe') drawRecipe(); if (view) drawDock();
}
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (view === 'tray') drawHome(); if (view === 'pantry') { drawPantry(); } if (view === 'recipe') drawRecipe(); if (view === 'signin' && !$('#signin').contains(document.activeElement)) drawSeat(); }, 120); });
addEventListener('hashchange', () => { if ($('#panel').querySelector('#chat')) { go(); return; } shut(); go(); });

/* a new version of the page keeps the tray, the step and the running timers */
const h = window.claude?.hot;
h?.snapshot?.(() => ({ tray, step, cur, timers, add: $('#rform') ? [...$('#rform').querySelectorAll('input:not([type=file]),textarea')].map(e => [e.id, e.value]) : null }));
function boot(d) {
  if (d?.tray) tray = d.tray.filter(have); else tray = ['egg', 'tomato', 'pepper'].filter(have);
  if (d?.cur) { cur = d.cur; step = d.step || 0; Object.assign(timers, d.timers || {}); }
  loadTalk(); go(); if (d?.add && view === 'add') d.add.forEach(([i, v]) => { const e = document.getElementById(i); if (e) e.value = v; });
  requestAnimationFrame(frame);
}
if (h?.ready) h.ready(d => boot(d || {})); else boot(h?.data || {});
document.fonts?.ready.then(() => view === 'tray' && !whip && !holding && drawHome());
connect().catch(() => {});
if (window.claude?.use) {
  claude.use('sample').then(async s => { if (!s) return; caps.think = s; try { caps.see = Math.min(12, (await s.limits()).images?.maxCount || 0); } catch {} drawDock(); if (view === 'pantry') drawPantryUi(); if (view === 'add' && !$('#rname')?.value) { $('#add').innerHTML = ''; drawAdd(); } });
  claude.use('dictation').then(d => { caps.hear = d; if (d && view === 'add' && !$('#rname')?.value) { $('#add').innerHTML = ''; drawAdd(); } });
  claude.use('tts').then(t => { caps.say = t; });
  claude.use('assets').then(a => { caps.keep = a; if (a && view === 'add' && !$('#rname')?.value) { $('#add').innerHTML = ''; drawAdd(); } });
}
}
