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
})();
