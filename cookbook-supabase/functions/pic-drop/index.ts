// The owner's Tampermonkey script in Brave asks here for the next dish that needs a Gemini picture, and sends the
// finished picture back. It proves itself with a secret token; only the token's SHA-256 is kept, in public.app_tokens.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sha = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const token = typeof b?.token === "string" ? b.token : "";
  const { data: t } = await db.from("app_tokens").select("sha256").eq("name", "pictures").maybeSingle();
  if (!token || token.length < 32 || !t || (await sha(token)) !== t.sha256) return json({ error: "bad_token" }, 403);

  if (b.action === "next") {
    const stale = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    const { data: rows } = await db.from("pic_queue").select("doc_id,dish,style,status,updated_at")
      .or(`status.eq.waiting,and(status.eq.making,updated_at.lt.${stale})`).order("created_at").limit(1);
    const it = rows?.[0];
    if (!it) return json({ none: true });
    const { data: cur } = await db.from("pic_queue").select("tries").eq("doc_id", it.doc_id).single();
    await db.from("pic_queue").update({ status: "making", tries: (cur?.tries ?? 0) + 1, updated_at: new Date().toISOString() }).eq("doc_id", it.doc_id);
    return json({ doc_id: it.doc_id, dish: it.dish, style: it.style });
  }

  const id = typeof b.doc_id === "string" ? b.doc_id : "";
  const { data: item } = await db.from("pic_queue").select("doc_id,tries").eq("doc_id", id).maybeSingle();
  if (!item) return json({ error: "unknown_dish" }, 404);

  if (b.action === "done") {
    const s = typeof b.webp === "string" ? b.webp : "";
    if (!s || s.length > 4_000_000) return json({ error: "bad_picture" }, 400);
    const bytes = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    if (String.fromCharCode(...bytes.slice(8, 12)) !== "WEBP") return json({ error: "not_webp" }, 400);
    const name = `pan-${id.replace(/[^a-z0-9-]/gi, "")}-${Date.now().toString(36)}.webp`;
    const up = await db.storage.from("pics").upload(name, bytes, { contentType: "image/webp", upsert: false });
    if (up.error) return json({ error: "upload_failed" }, 502);
    const { data: doc } = await db.from("docs").select("data").eq("id", id).maybeSingle();
    if (doc) await db.from("docs").update({ data: { ...doc.data, pan: name }, updated_at: new Date().toISOString() }).eq("id", id);
    await db.from("pic_queue").update({ status: "done", pic: name, note: doc ? null : "no recipe doc yet", updated_at: new Date().toISOString() }).eq("doc_id", id);
    return json({ ok: true, pic: name });
  }
  if (b.action === "limit") {
    await db.from("pic_queue").update({ status: "waiting", tries: Math.max(0, item.tries - 1), updated_at: new Date().toISOString() }).eq("doc_id", id);
    return json({ ok: true });
  }
  if (b.action === "failed") {
    const note = String(b.note || "").slice(0, 200);
    await db.from("pic_queue").update({ status: item.tries >= 3 ? "failed" : "waiting", note, updated_at: new Date().toISOString() }).eq("doc_id", id);
    return json({ ok: true });
  }
  return json({ error: "bad_action" }, 400);
});
