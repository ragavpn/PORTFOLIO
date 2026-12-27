// The owner's Tampermonkey script in Brave asks here for the next picture the cookbook needs (a dish, or a bowl for a
// new ingredient), makes it in Gemini and sends it back. The wording of each picture request lives here, so it can
// change without reinstalling the script. The script proves itself with a secret token; only its SHA-256 is kept.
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

const PAN = "the exact pan from the shakshuka picture earlier in this chat: a round, shallow, brushed stainless steel pan with two curved loop handles on opposite sides, one sticking out at the top left and one at the bottom right, and no long handle";
const PROMPTS: Record<string, (d: string) => string> = {
  pan: (d) => `Generate a new square image, not an edit, with a transparent background. Use ${PAN}. Same light and same crop as those pictures, seen exactly from above, filled with a new dish: ${d}. The food fills the pan right up to the rim, natural and uneven, nothing symmetrical. Glossy, crisp fine texture, deep contrast, vivid appetising colour. No text.`,
  plate: (d) => `Generate a new square image, not an edit, with a transparent background. Same light and art style as the pan pictures in this chat, seen exactly from above: a plain white round plate holding a few pieces of ${d}. Natural and uneven, glossy, crisp fine texture, deep contrast, vivid appetising colour. No text.`,
  glass: (d) => `Generate a new square image, not an edit, with a transparent background. Same light and art style as the pan pictures in this chat, seen from slightly above: a clear glass holding ${d}. Glossy, crisp, deep contrast, vivid appetising colour. No text.`,
  bowl: (d) => `Generate a new square image, not an edit, with a transparent background. Seen exactly from above: one small round brushed stainless steel prep bowl, centred and filling most of the frame, holding ${d} as you would measure it out for cooking. Same light and art style as the pan pictures in this chat, crisp fine texture, deep contrast, vivid natural colour. Only the bowl and what is in it. No text.`,
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const token = typeof b?.token === "string" ? b.token : "";
  const { data: t } = await db.from("app_tokens").select("sha256").eq("name", "pictures").maybeSingle();
  if (!token || token.length < 32 || !t || (await sha(token)) !== t.sha256) return json({ error: "bad_token" }, 403);
  const v2 = Number(b.v) >= 2;

  if (b.action === "next") {
    const stale = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    let q = db.from("pic_queue").select("doc_id,dish,style,status,updated_at")
      .or(`status.eq.waiting,and(status.eq.making,updated_at.lt.${stale})`);
    if (!v2) q = q.neq("style", "bowl");                  // the first script only knows dishes
    const { data: rows } = await q.order("created_at").limit(1);
    const it = rows?.[0];
    if (!it) return json({ none: true });
    const { data: cur } = await db.from("pic_queue").select("tries").eq("doc_id", it.doc_id).single();
    await db.from("pic_queue").update({ status: "making", tries: (cur?.tries ?? 0) + 1, updated_at: new Date().toISOString() }).eq("doc_id", it.doc_id);
    const prompt = (PROMPTS[it.style] || PROMPTS.pan)(it.dish);
    return json({ doc_id: it.doc_id, dish: it.dish, style: it.style, prompt, size: it.style === "bowl" ? 512 : 900 });
  }

  const id = typeof b.doc_id === "string" ? b.doc_id : "";
  const { data: item } = await db.from("pic_queue").select("doc_id,tries").eq("doc_id", id).maybeSingle();
  if (!item) return json({ error: "unknown_dish" }, 404);

  if (b.action === "done") {
    const s = typeof b.webp === "string" ? b.webp : "";
    if (!s || s.length > 4_000_000) return json({ error: "bad_picture" }, 400);
    const bytes = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    if (String.fromCharCode(...bytes.slice(8, 12)) !== "WEBP") return json({ error: "not_webp" }, 400);
    const bowl = id.startsWith("i-");
    const name = `${bowl ? "bowl" : "pan"}-${id.replace(/[^a-z0-9-]/gi, "")}-${Date.now().toString(36)}.webp`;
    const up = await db.storage.from("pics").upload(name, bytes, { contentType: "image/webp", upsert: false });
    if (up.error) return json({ error: "upload_failed" }, 502);
    const { data: doc } = await db.from("docs").select("data").eq("id", id).maybeSingle();
    if (bowl) await db.from("docs").upsert({ id, data: { ...(doc?.data || {}), pic: name }, updated_at: new Date().toISOString() });
    else if (doc) await db.from("docs").update({ data: { ...doc.data, pan: name }, updated_at: new Date().toISOString() }).eq("id", id);
    await db.from("pic_queue").update({ status: "done", pic: name, note: doc || bowl ? null : "no recipe doc yet", updated_at: new Date().toISOString() }).eq("doc_id", id);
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
