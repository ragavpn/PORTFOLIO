/* The cuisine globe and its maps. root: the page. list: [{n, c, lon, lat, z, r: [recipes]}], c being the country's name on the map.
   o: {plate(recipe, size), open(id), all(name), at: a cuisine to start on, moved(name or null)}. Gives back {stop, go(name)}. */
function cuisineGlobe(root, list, o) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, safe = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), $ = (s, e = root) => e.querySelector(s), CUI = list;
  const ran = s => { let a = s * 9301 + 49297; return (lo = 0, hi = 1) => { a = (a * 9301 + 49297) % 233280; return lo + a / 233280 * (hi - lo); }; };
  const land110 = GEO.feature(W110, W110.objects.countries), land50 = GEO.feature(W50, W50.objects.countries);
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, out3 = t => 1 - (1 - t) ** 3, mix = (a, b, t) => a + (b - a) * t, setT = (g, S) => g.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
  const flatProj = (c, s, x, y) => GEO.geoEquirectangular().center([c.lon, c.lat]).scale(s).translate([x, y]).precision(0);
const spot = () => innerWidth > 760 ? [.5, .5] : [.5, .49];
function flatMap(g, W, H, c, s, pal, shapes = land50) {
  const [px, py] = spot(), pr = flatProj(c, s, W * px, H * py).clipExtent([[-20, -20], [W + 20, H + 20]]), path = GEO.geoPath(pr, g);
  g.fillStyle = pal.sea; g.fillRect(0, 0, W, H); if (pal.under) { g.save(); g.translate(pal.under[0], pal.under[1]); g.beginPath(); path(shapes); g.fillStyle = pal.under[2]; g.fill(); g.restore(); }
  g.beginPath(); path(shapes); g.fillStyle = pal.land; g.fill(); g.lineJoin = 'round'; g.strokeStyle = pal.line; g.lineWidth = pal.w; g.stroke();
  const f = shapes.features.find(f => f.properties.name === c.c); if (f) { g.beginPath(); path(f); g.fillStyle = pal.hot; g.fill(); g.strokeStyle = pal.hotLine; g.lineWidth = pal.w * 1.6; g.stroke(); }
}
  let g, dots, puffs, bits; const pal = { sea: '#2349B4', land: '#EADFC8', line: '#1D1A18', w: 1.6, hot: '#C5311B', hotLine: '#1D1A18', under: [9, 11, 'rgba(21,39,87,.75)'] };
  const api = { spin: 1.25, done: 2.35,
      init(S) { g = $('.g').getContext('2d'); dots = document.createElement('canvas'); const n = Math.ceil(S.R * 2), d = dots.getContext('2d'); dots.width = dots.height = n; d.fillStyle = '#142A66'; const st = 8; for (let y = 0, k = 0; y < n; y += st * .87, k++) for (let x = (k % 2) * st / 2; x < n; x += st) { const dx = (x - n * .36) / S.R, dy = (y - n * .32) / S.R, q = clamp((Math.hypot(dx, dy) - .55) * 1.05); if (Math.hypot(x - S.R, y - S.R) < S.R - 2 && q > .05) { d.beginPath(); d.arc(x, y, q * st * .66, 0, 7); d.fill(); } } },
      start(S) { const r = ran(S.c.lon | 0 + 400); puffs = Array.from({ length: 46 }, (_, i) => ({ a: r(0, 6.283), d: r(.2, 1), s: r(.5, 1), k: r(0, .14) })); bits = Array.from({ length: 34 }, (_, i) => ({ a: r(0, 6.283), v: r(.6, 1.5), s: r(26, 92), w: r(-7, 7), c: ['#C5311B', '#EFB22B', '#2349B4', '#EADFC8'][i % 4], p: Array.from({ length: 7 }, (_, k) => [k / 7 * 6.283, r(.6, 1)]) })); },
      draw(S) {
        const { W, H, R, cx, cy, t, c } = S; setT(g, S); g.clearRect(0, 0, W, H); const k = clamp((t - 1.25) / 1.0);
        if (S.mode === 'idle' || t < 1.42) {
          const p = S.mode === 'idle' ? 0 : clamp(t / 1.25), b = clamp((performance.now() - S.born) / 500), wob = Math.sin(t * 46) * p * p * 9, q = (S.freeze ? 1 : mix(.3, 1, 1 + 2.2 * (b - 1) ** 3 + 1.2 * (b - 1) ** 2)) * (1 - Math.sin(p * 3.14) * .1 + p * p * .22); g.save(); g.translate(cx + wob, cy); g.rotate(-.2 + p * p * .3); g.scale(q * (1 + p * p * .06), q);
          g.fillStyle = 'rgba(20,12,6,.36)'; g.beginPath(); g.arc(R * .07, R * .1, R * 1.02, 0, 7); g.fill(); g.fillStyle = '#C5311B'; g.beginPath(); g.arc(-R * .035, R * .03, R * 1.03, 0, 7); g.fill(); g.fillStyle = '#2349B4'; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
          const pr = GEO.geoOrthographic().scale(R).translate([0, 0]).rotate([S.rot, -16]).clipAngle(90).precision(.6), path = GEO.geoPath(pr, g); g.beginPath(); path(GEO.geoGraticule10()); g.strokeStyle = 'rgba(234,223,200,.22)'; g.lineWidth = 1; g.stroke();
          const smear = Math.min(5, Math.floor(S.v / 7)); for (let i = smear; i >= 0; i--) { g.globalAlpha = i ? .28 : 1; const q2 = i ? GEO.geoPath(GEO.geoOrthographic().scale(R).translate([0, 0]).rotate([S.rot - i * S.v * .7, -16]).clipAngle(90).precision(2), g) : path; g.beginPath(); q2(land110); g.fillStyle = '#EADFC8'; g.fill(); if (!i) { g.strokeStyle = '#1D1A18'; g.lineWidth = 1.3; g.lineJoin = 'round'; g.stroke(); } } g.globalAlpha = 1;
          if (p < .4) for (const u of CUI) if (GEO.geoContains({ type: 'Sphere' }, [0, 0]) ) { const la = u.lat * Math.PI / 180, lo = (u.lon + S.rot) * Math.PI / 180, ph = -16 * Math.PI / 180, z = Math.sin(-ph) * Math.sin(la) + Math.cos(ph) * Math.cos(la) * Math.cos(lo); if (z > .1) { const xy = pr([u.lon, u.lat]); g.beginPath(); g.arc(xy[0], xy[1], 6.5, 0, 7); g.fillStyle = '#C5311B'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#F6F0E3'; g.stroke(); } }
          g.drawImage(dots, -R, -R, R * 2, R * 2); g.beginPath(); g.arc(0, 0, R, 0, 7); g.strokeStyle = '#1D1A18'; g.lineWidth = 5; g.stroke();
          if (p > .25) { g.strokeStyle = '#F6F0E3'; g.lineCap = 'round'; for (let i = 0; i < 12; i++) { const y = Math.sin(i * 2.4) * .92, x = Math.sqrt(1 - y * y), l = .25 + .5 * Math.abs(Math.sin(i * 7.1 + t * 30)); g.lineWidth = 2 + (i % 3) * 2; g.globalAlpha = p; g.beginPath(); g.moveTo(R * (x + .06), y * R); g.lineTo(R * (x + .06 + l * p), y * R); g.moveTo(-R * (x + .06), y * R); g.lineTo(-R * (x + .06 + l * p), y * R); g.stroke(); } g.globalAlpha = 1; }
          g.restore();
        }
        if (S.mode !== 'idle' && t >= 1.42) flatMap(g, W, H, c, zoom(c) * mix(.24, 1, out3(clamp((t - 1.42) / .9))), pal);
        if (S.mode !== 'idle' && k > 0 && k < 1) { const M = Math.hypot(W, H) * .5; for (const pass of [0, 1, 2]) for (const u of puffs) { const kk = clamp((k - u.k) / (1 - u.k)), gr = kk < .3 ? out3(kk / .3) : 1 - ease((kk - .3) / .7), rr = M * .34 * u.s * gr; if (rr <= 0) continue; const d = M * u.d * (.35 + .75 * out3(kk)), x = cx + Math.cos(u.a) * d, y = cy + Math.sin(u.a) * d; g.beginPath(); g.arc(x + (pass === 2 ? -rr * .12 : 0), y + (pass === 2 ? -rr * .14 : 0), pass === 0 ? rr + 5 : pass === 1 ? rr : rr * .8, 0, 7); g.fillStyle = ['#1D1A18', '#e2d6bb', '#F6F0E3'][pass]; g.fill(); } for (const u of bits) { const d = M * u.v * 1.25 * out3(k), y = cy + Math.sin(u.a) * d + 420 * k * k; g.save(); g.translate(cx + Math.cos(u.a) * d, y); g.rotate(u.w * k); g.scale(1, Math.cos(k * 9 + u.a)); g.beginPath(); u.p.forEach(([a, r], i) => g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * u.s, Math.sin(a) * r * u.s)); g.closePath(); g.fillStyle = u.c; g.fill(); g.restore(); } }
      }
  };
  const arrow = d => `<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="${d}"/></svg>`;
  root.innerHTML = `<div class="word" aria-hidden="true">World</div><h1 class="t">Cuisines</h1><canvas class="g" aria-hidden="true"></canvas><div class="res" hidden></div><div class="names" role="group" aria-label="Cuisines">${list.map((c, i) => `<button type="button" data-c="${i}">${safe(c.n)}</button>`).join('')}</div><button type="button" class="nudge l" aria-label="Earlier cuisines">${arrow('M20 12H4M11 5l-7 7 7 7')}</button><button type="button" class="nudge r" aria-label="More cuisines">${arrow('M4 12h16M13 5l7 7-7 7')}</button>`;
  root.classList.remove('gone', 'dive');
  const res = $('.res'), strip = $('.names'), cv = $('.g'), S = { dpr: Math.min(2, devicePixelRatio || 1), rot: -40, v: .22, mode: 'idle', t: 0, c: null, born: performance.now() - (o.grown ? 600 : 0) };
  let live = true, last = performance.now(), held = null, hop = null, page = 0, timer;
  const zoom = c => Math.max(S.W, S.H * .9) * c.z;
  const size = () => { S.W = root.clientWidth || innerWidth; S.H = root.clientHeight || innerHeight; S.R = Math.min(S.W * (S.W > 760 ? .3 : .42), S.H * .345); S.cx = S.W / 2; S.cy = S.H * .455; cv.width = S.W * S.dpr; cv.height = S.H * S.dpr; api.init(S); };
  /* one picture of the flat map: wherever the camera is */
  const still = (c, z = zoom(c), shapes) => { setT(g, S); flatMap(g, S.W, S.H, c, z, pal, shapes); };
  const loop = n => {
    if (!live) return; const dt = Math.min(.05, (n - last) / 1000); last = n;
    if (S.mode === 'idle') { if (held == null) S.rot += S.v * dt * 60; S.v += ((calm ? .03 : .22) - S.v) * .03; api.draw(S, dt); }
    else if (S.mode === 'go') { S.t += dt; if (S.t < api.spin) { S.v = Math.min(46, S.v * (1 + dt * 6.5) + dt * 9); S.rot += S.v * dt * 60; } api.draw(S, dt); if (S.t >= api.done) arrive(); }
    else if (S.mode === 'hop') {                          // out a little, across, and in again
      hop.t += dt / hop.long; const t = clamp(hop.t), e = ease(t), lift = 1 - hop.lift * Math.sin(Math.PI * t) ** 1.15;
      still({ lon: mix(hop.a.lon, hop.b.lon, e), lat: mix(hop.a.lat, hop.b.lat, e), c: t < .5 ? hop.a.c : hop.b.c }, Math.exp(mix(Math.log(zoom(hop.a)), Math.log(zoom(hop.b)), e)) * lift, land110);
      if (t >= 1) arrive();
    }
    requestAnimationFrame(loop);
  };
  const arrive = () => { S.mode = 'map'; still(S.c); root.classList.remove('dive'); show(); mark(); o.moved?.(S.c.n); };
  const mark = () => { strip.querySelectorAll('button').forEach((b, i) => { const on = S.c === list[i]; b.toggleAttribute('aria-current', on); if (on) strip.scrollTo({ left: b.offsetLeft - strip.clientWidth / 2 + b.offsetWidth / 2, behavior: calm ? 'auto' : 'smooth' }); }); };
  const show = () => {
    const c = S.c, big = S.W > 760, [px, py] = spot(), D = big ? Math.min(190, S.H * .205, S.W * .15) : Math.min(116, S.W * .3, S.H * .15);
    const at = big ? [[.2, .43], [.345, .63], [.655, .63], [.8, .43], [.655, .2]] : [[.24, .29], [.77, .33], [.23, .6], [.76, .63]], n = at.length, pages = Math.ceil(c.r.length / n), from = (page % pages) * n, rows = c.r.slice(from, from + n), xy = at.map(([x, y]) => [x * S.W, y * S.H]);
    const pr = flatProj(c, zoom(c), S.W * px, S.H * py), taken = [...xy.slice(0, rows.length).map(p => [...p, D * .8]), [S.W * px, S.H * py, 46]], near = [];
    for (const u of list) { if (u === c) continue; const [x, y] = pr([u.lon, u.lat]); if (x < 60 || x > S.W - 60 || y < (big ? 170 : 130) || y > S.H - 170 || (big && y < 230 && x < S.W * .5) || taken.some(p => Math.hypot(p[0] - x, (p[1] - y) * 1.3) < p[2] + 34)) continue; taken.push([x, y, 34]); near.push([u, x, y]); }
    res.innerHTML = `<svg class="links" viewBox="0 0 ${S.W} ${S.H}" aria-hidden="true">${rows.map((r, i) => { const [x, y] = xy[i], x0 = px * S.W, y0 = py * S.H; return `<path d="M${x0} ${y0}Q${(x + x0) / 2} ${(y + y0) / 2 - 40} ${x} ${y}"/>`; }).join('')}</svg><i class="pin" style="left:${px * 100}%;top:${py * 100}%"></i>`
      + near.map(([u, x, y]) => `<button type="button" class="hopto" data-hop="${list.indexOf(u)}" style="left:${x}px;top:${y}px"><i></i>${safe(u.n)}</button>`).join('')
      + `<h2 class="big">${safe(c.n)}</h2><div class="acts">${pages > 1 ? `<button type="button" class="inkb" data-next>More dishes</button>` : ''}<button type="button" class="inkb" data-all>${c.r.length === 1 ? 'Its recipe' : `All ${c.r.length}`}</button><button type="button" class="lime" data-back>Back to the globe</button></div>`
      + rows.map((r, i) => `<button type="button" class="plate" data-r="${safe(r.id)}" style="--d:${D}px;--dl:${.08 + i * .08}s;left:${xy[i][0]}px;top:${xy[i][1]}px">${o.plate(r, D)}<span class="nm">${safe(r.name)}</span></button>`).join('');
    res.hidden = false; res.classList.remove('off');
  };
  const clear = then => { res.classList.add('off'); clearTimeout(timer); timer = setTimeout(() => { if (live) { res.hidden = true; then(); } }, calm ? 0 : 330); };
  const back = () => { S.mode = 'wait'; clear(() => { root.classList.remove('gone'); S.mode = 'idle'; S.t = 0; S.v = calm ? .03 : 14; S.rot = -S.c.lon; S.c = null; S.born = performance.now(); mark(); o.moved?.(null); }); };
  const go = i => {
    const c = list[i]; if (!c || c === S.c) return;
    if (S.mode === 'idle') { S.c = c; page = 0; S.mode = 'go'; S.t = calm ? api.done : 0; root.classList.add('gone', 'dive'); api.start(S); }
    else if (S.mode === 'map') {
      const a = S.c, far = Math.hypot(c.lon - a.lon, c.lat - a.lat); S.c = c; page = 0; mark(); S.mode = 'wait';
      clear(() => { hop = { a, b: c, t: calm ? 1 : 0, long: Math.min(2.1, 1.05 + far / 130), lift: Math.min(.72, .34 + far / 160) }; S.mode = 'hop'; });
    }
  };
  strip.onclick = e => { const b = e.target.closest('button'); if (b) go(+b.dataset.c); };
  res.onclick = e => { const b = e.target.closest('button'); if (!b || S.mode !== 'map') return; const d = b.dataset; if (d.hop) go(+d.hop); else if (d.r) o.open(d.r); else if ('back' in d) back(); else if ('all' in d) o.all(S.c.n); else if ('next' in d) { S.mode = 'wait'; clear(() => { page++; S.mode = 'map'; show(); }); } };
  cv.onpointerdown = e => { held = e.clientX; try { cv.setPointerCapture(e.pointerId); } catch {} };
  cv.onpointermove = e => { if (held == null || S.mode !== 'idle') return; const d = e.clientX - held; held = e.clientX; S.rot += d * 57 / S.R; S.v = d * 1.1; };
  cv.onpointerup = cv.onpointercancel = () => held = null;
  const wheel = e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { strip.scrollLeft += e.deltaY; e.preventDefault(); } }; strip.addEventListener('wheel', wheel, { passive: false });
  /* the arrows above the strip: each moves it most of a screen, and rests at its end */
  const [less, more] = root.querySelectorAll('.nudge'), ends = () => { const end = strip.scrollWidth - strip.clientWidth; less.hidden = more.hidden = end < 4; less.disabled = strip.scrollLeft < 4; more.disabled = strip.scrollLeft > end - 4; };
  const nudge = d => strip.scrollBy({ left: d * strip.clientWidth * .7, behavior: calm ? 'auto' : 'smooth' }); less.onclick = () => nudge(-1); more.onclick = () => nudge(1);
  strip.addEventListener('scroll', ends, { passive: true });
  const fit = () => { size(); ends(); if (S.mode === 'map') { still(S.c); show(); } }; addEventListener('resize', fit);
  size(); ends(); document.fonts?.ready.then(() => { if (live) ends(); }); const first = list.find(c => c.n === o.at); if (first) { S.c = first; root.classList.add('gone'); arrive(); }
  requestAnimationFrame(loop);
  return { stop() { live = false; clearTimeout(timer); removeEventListener('resize', fit); }, go: n => go(list.findIndex(c => c.n === n)) };
}
