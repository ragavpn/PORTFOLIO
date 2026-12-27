/* The live site's link to Supabase. The key below is the public one: it only lets a visitor read the cookbook and join
   the waitlist. Every change is checked by the database itself, which accepts it only from the owner's signed-in Gmail. */
(() => {
  const CFG = { url: 'https://kuejdhcdirilkotouape.supabase.co', key: 'sb_publishable_yHt1ozQ9Gw3H0PANVEIxHQ_yVxwZrSW', email: 'ragavpn2005@gmail.com' };
  if (!CFG.url || !window.supabase) return;
  document.documentElement.classList.add('live');
  const sb = supabase.createClient(CFG.url, CFG.key, { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true } });
  window.BB = {
    sb, email: CFG.email, owner: false,
    pic: a => `${CFG.url}/storage/v1/object/public/pics/${encodeURIComponent(a)}`,
    keep: { upload: async blob => {
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${(blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')}`;
      const { error } = await sb.storage.from('pics').upload(id, blob, { contentType: blob.type || 'image/jpeg', upsert: false });
      if (error) throw new Error(error.message); return { id };
    } },
    signIn: () => sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname + '#signin', queryParams: { prompt: 'select_account' } } }),
    signOut: () => sb.auth.signOut()
  };

  /* Listening and reading aloud use the browser's own speech, so they cost nothing. Brave has the listening part
     switched off (it would need Google's servers), so there the microphone stays hidden and you type instead. */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR && !navigator.brave) {
    const L = { p: new Set(), f: new Set(), s: new Set() }; let rec = null, ended = null;
    const on = (set, cb) => { set.add(cb); return () => set.delete(cb); }, emit = (set, v) => set.forEach(f => { try { f(v); } catch {} });
    BB.hear = {
      onPartial: cb => on(L.p, cb), onFinal: cb => on(L.f, cb), onState: cb => on(L.s, cb),
      start: () => new Promise((yes, no) => {
        if (rec) try { rec.abort(); } catch {}
        const r = rec = new SR(); let up = false;
        r.lang = navigator.language || 'en-US'; r.interimResults = true; r.continuous = true;
        r.onstart = () => { up = true; emit(L.s, { state: 'listening' }); yes(); };
        r.onresult = e => { let part = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const x = e.results[i]; if (x.isFinal) emit(L.f, { text: x[0].transcript }); else part += x[0].transcript; } if (part) emit(L.p, { text: part }); };
        r.onerror = e => { if (!up) { const code = /not-allowed|service-not-allowed|audio-capture/.test(e.error) ? 'not_granted' : e.error; no(Object.assign(new Error(code), { code })); } };
        r.onend = () => { if (rec === r) rec = null; emit(L.s, { state: 'idle' }); ended?.(); ended = null; };
        try { r.start(); } catch (x) { no(x); }
      }),
      stop: () => new Promise(yes => { if (!rec) return yes(); ended = yes; try { rec.stop(); } catch { yes(); } })
    };
  }
  const plain = 'speechSynthesis' in window ? {
    speak: text => new Promise(yes => { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = navigator.language || 'en-US'; u.onend = u.onerror = () => yes(); speechSynthesis.speak(u); }),
    stop: () => speechSynthesis.cancel()
  } : null;
  /* for the owner, answers are read in the "Belt & Bowl Chef" voice through the Supabase function "voice" (ElevenLabs);
     if that fails for any reason, the browser's own voice reads it instead */
  let chef = false, playing = null;
  async function chefSay(text) {
    const { data } = await sb.auth.getSession(), t = data.session?.access_token; if (!t) throw new Error('signed out');
    const r = await fetch(`${CFG.url}/functions/v1/voice`, { method: 'POST', headers: { Authorization: 'Bearer ' + t, apikey: CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
    if (!r.ok) throw new Error('voice ' + r.status);
    const url = URL.createObjectURL(await r.blob()), a = new Audio(url);
    return new Promise(yes => { const end = () => { URL.revokeObjectURL(url); if (playing === a) playing = null; yes(); }; playing = a; a.onended = a.onerror = a.onpause = end; a.play().catch(end); });
  }
  BB.chefReady = async () => { try { const { data } = await sb.auth.getSession(), t = data.session?.access_token; if (!t) return (chef = false);
    const r = await fetch(`${CFG.url}/functions/v1/voice`, { method: 'POST', headers: { Authorization: 'Bearer ' + t, apikey: CFG.key, 'Content-Type': 'application/json' }, body: '{"ping":true}' });
    return (chef = r.ok && !!(await r.json()).ready); } catch { return (chef = false); } };
  /* reels pasted on the Add page go to the Supabase function "reel", which starts the private GitHub worker */
  BB.reel = async body => { try { const { data } = await sb.auth.getSession(), t = data.session?.access_token; if (!t) return { error: 'signed_out' };
    const r = await fetch(`${CFG.url}/functions/v1/reel`, { method: 'POST', headers: { Authorization: 'Bearer ' + t, apikey: CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    try { return await r.json(); } catch { return { error: 'http_' + r.status }; } } catch { return { error: 'offline' }; } };
  BB.reelJobs = async () => { const { data } = await sb.from('reel_jobs').select('id,code,status,note,doc_id,handle,cover,created_at').order('created_at', { ascending: false }).limit(12); return data || []; };
  BB.say = {
    speak: async text => { if (chef && BB.owner) { try { return await chefSay(text); } catch {} } return plain?.speak(text); },
    stop: () => { playing?.pause(); plain?.stop(); }
  };

  /* Claude, for the owner only: the page runs the conversation and its tools, and the Supabase function "kitchen"
     makes each call with the owner's Anthropic key. It refuses anyone who is not the owner's signed-in Gmail. */
  const fail = (code, msg) => Object.assign(new Error(msg || code), { code });
  const b64 = blob => new Promise((y, n) => { const r = new FileReader(); r.onload = () => y(String(r.result).split(',')[1]); r.onerror = () => n(fail('bad_image')); r.readAsDataURL(blob); });
  const pics = async (images = []) => Promise.all(images.map(async b => ({ type: 'image', source: { type: 'base64', media_type: /^image\/(png|gif|webp)$/.test(b.type) ? b.type : 'image/jpeg', data: await b64(b) } })));
  async function call(body, signal) {
    const { data } = await sb.auth.getSession(), t = data.session?.access_token; if (!t) throw fail('not_granted');
    let res;
    try { res = await fetch(`${CFG.url}/functions/v1/kitchen`, { method: 'POST', signal, headers: { Authorization: 'Bearer ' + t, apikey: CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
    catch (e) { throw fail(e.name === 'AbortError' ? 'cancelled' : 'unavailable', e.message); }
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw fail(res.status === 429 ? 'rate_limited' : res.status === 403 ? 'not_granted' : out.error || 'unavailable');
    return out;
  }
  const said = content => (content || []).filter(c => c.type === 'text').map(c => c.text).join('').trim();
  async function think(messages, { tools = [], images, signal, onText, effort } = {}) {
    const msgs = [];
    for (const m of (typeof messages === 'string' ? [{ role: 'user', content: messages }] : messages)) {
      const last = msgs.at(-1), text = String(m.content ?? '');
      if (last && last.role === m.role) last.content[0].text += '\n\n' + text; else msgs.push({ role: m.role, content: [{ type: 'text', text }] });
    }
    if (images?.length) msgs.at(-1).content.unshift(...await pics(images));
    const defs = tools.map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema || { type: 'object', properties: {} } }));
    let spoken = '';
    for (let round = 0; round < 6; round++) {
      const r = await call({ messages: msgs, tools: defs, effort: effort || 'medium' }, signal);
      if (r.stop_reason === 'refusal') throw fail('refused');
      const s = said(r.content); if (s) { spoken = s; onText?.({ text: s }); }
      if (r.stop_reason !== 'tool_use') return { text: spoken };
      msgs.push({ role: 'assistant', content: r.content });
      const results = [];
      for (const c of r.content.filter(c => c.type === 'tool_use')) {
        if (signal?.aborted) throw fail('cancelled');
        let out, bad = false;
        try { const t = tools.find(x => x.name === c.name); if (!t) throw new Error('No such tool'); out = String(await t.execute(c.input || {}) ?? 'Done'); }
        catch (e) { out = 'Failed: ' + e.message; bad = true; }
        results.push({ type: 'tool_result', tool_use_id: c.id, content: out, ...(bad ? { is_error: true } : {}) });
      }
      msgs.push({ role: 'user', content: results });
    }
    return { text: spoken };
  }
  think.json = async (prompt, { images, signal } = {}) => {
    const r = await call({ messages: [{ role: 'user', content: [...await pics(images), { type: 'text', text: prompt + '\n\nAnswer with the JSON object only, no other words.' }] }], effort: 'medium' }, signal);
    if (r.stop_reason === 'refusal') throw fail('refused');
    const s = said(r.content);
    try { return JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)); } catch { throw fail('bad_json', 'The answer was not JSON'); }
  };
  think.limits = async () => ({ images: { maxCount: 8 } });
  BB.think = think;
  BB.claudeReady = async () => { try { return !!(await call({ ping: true })).ready; } catch { return false; } };
})();
