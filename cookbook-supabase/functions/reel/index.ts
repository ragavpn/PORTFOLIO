// Turns an Instagram reel into a recipe for the cookbook.
// The owner pastes a link on the Add page ("start"); this starts the private GitHub worker, which fetches the reel,
// sends back its cover and a dozen frames ("get", "upload", "ready"), and this function asks Claude to write the
// recipe from the caption in its own words, picking a frame for each step. With no method in the caption the job
// waits for the owner to paste one ("method"). Each run gets a one-time ticket for its own job; only its SHA-256 is kept.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const OWNER = "ragavpn2005@gmail.com";
const MODEL = "claude-opus-5-6";
const REPO = "ragavpn/cookbook-worker";
const FRAMES = 12;
const BASE = "tomato:Tomatoes, egg:Eggs, pepper:Red pepper, onion:Red onion, garlic:Garlic, spinach:Spinach, feta:Feta, parsley:Parsley, lemon:Lemon, potato:Potatoes, apple:Apples, orange:Oranges, blueberry:Blueberries, butter:Butter, rice:Rice, lentil:Red lentils, chickpea:Chickpeas, pasta:Spaghetti, oil:Olive oil, tin:Tinned tomatoes, cumin:Cumin, paprika:Paprika, turmeric:Turmeric, honey:Honey, flour:Flour, bean:Black beans";
const CATS = ["veg", "fruit", "meat", "fish", "dairy", "grain", "tin", "sauce", "spice", "herb", "other"];

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sha = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const now = () => new Date().toISOString();
const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "reel";
const codeOf = (u: string) => (u.match(/instagram\.com\/(?:[A-Za-z0-9_.]+\/)?(?:reel|reels|p)\/([A-Za-z0-9_-]{5,40})/) || [])[1] || "";

// the ingredient bowls the site already has pictures for, by name (DRAWN.x in reels.js)
let drawnCache: Set<string> | null = null;
async function drawn() {
  if (drawnCache) return drawnCache;
  try {
    const t = await (await fetch("https://ragavwithouttheh.work/cooklikeanadultcuziguessyouareone/reels.js")).text();
    drawnCache = new Set(JSON.parse(t.match(/const DRAWN = (\{[\s\S]*?\});/)![1]).x.filter((x: string) => !x.startsWith("b_")));
  } catch { drawnCache = new Set(); }
  return drawnCache;
}

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const setJob = (id: string, v: Record<string, unknown>) => db.from("reel_jobs").update({ ...v, updated_at: now() }).eq("id", id);

async function dispatch(job: string) {
  const ticket = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/[^A-Za-z0-9]/g, "");
  await setJob(job, { ticket_sha: await sha(ticket) });
  const gh = Deno.env.get("GH_WORKER_TOKEN");
  if (!gh) return "no_github_token";
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/reel.yml/dispatches`, {
    method: "POST",
    headers: { Authorization: `Bearer ${gh}`, Accept: "application/vnd.github+json", "User-Agent": "belt-and-bowl", "X-GitHub-Api-Version": "2022-11-28" },
    body: JSON.stringify({ ref: "main", inputs: { job, ticket } }),
  });
  return r.ok ? "" : `github_${r.status}`;
}

const SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["has_method", "why", "name", "title", "cui", "time", "serves", "style", "ing", "steps"],
  properties: {
    has_method: { type: "boolean" },
    why: { type: "string" },
    name: { type: "string" },
    title: { type: "array", items: { type: "string" } },
    cui: { type: "string" },
    time: { type: "integer" },
    serves: { type: "integer" },
    style: { type: "string", enum: ["pan", "plate", "glass"] },
    ing: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "amount", "name", "cat"], properties: {
      id: { type: "string" }, amount: { type: "string" }, name: { type: "string" }, cat: { type: "string", enum: CATS } } } },
    steps: { type: "array", items: { type: "object", additionalProperties: false, required: ["h", "t", "min", "use", "frame"], properties: {
      h: { type: "string" }, t: { type: "string" }, min: { type: "integer" }, use: { type: "array", items: { type: "string" } }, frame: { type: "integer" } } } },
  },
};

const PROMPT = (text: string, handle: string, n: number, pics: string) => `You turn a cooking reel into a recipe card for a personal cookbook.

Below is the reel's caption${handle ? ` from @${handle}` : ""}, and possibly a method the owner pasted. ${n} frames from the video follow, numbered 0 to ${n - 1} in time order.

Set has_method to true only if the text gives the ingredients and enough of a method to cook the dish. If it doesn't (just a dish name, a story, "recipe in comments", or ingredients with no method), set has_method false, set why to one plain sentence for the owner saying what is missing, such as "The caption lists the ingredients but not how to cook them.", and fill the other fields with short placeholders (empty lists are fine).

Write everything in your own words, never copying the caption's sentences. Keep the creator's amounts, temperatures and times exactly; never invent an amount (use "to taste" or leave it vague). Use metric where the text does.
- name: plain dish name, sentence case, under 40 characters. title: the same name split into 2 or 3 short lines for a poster.
- cui: the cuisine in one or two words. time: total minutes. serves: people.
- style: "glass" for drinks, "plate" for wraps, burgers, rolls, sandwiches, cakes or bakes served as pieces, otherwise "pan".
- ing: every ingredient, leaving out water and salt or pepper that is only used to season. id is one of these pantry ids when it is the same thing: ${BASE}. Otherwise, if it is the same thing as one of these ingredients that already have pictures, id is "x-" plus that name: ${pics}. Otherwise id is "x-" plus the ingredient in lowercase words joined by hyphens, e.g. "x-soy-sauce". name is how a shopping list would say it. cat is its kind.
- steps: 3 to 7 steps. h is a heading of one to three words. t is one or two short sentences. min is the minutes the step takes if the text says or it is obvious, else 0. use lists the ids of the ingredients that step adds. frame is the number of the frame that best shows how the food should look at the end of that step, or -1 if none shows it.

Caption and method:
"""
${text.slice(0, 6000)}
"""`;

async function writeRecipe(id: string, text: string) {
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  const { data: job } = await db.from("reel_jobs").select("*").eq("id", id).single();
  if (!job) return;
  if (!key) { await setJob(id, { status: "failed", note: "The Anthropic key isn't in Supabase." }); return; }
  await setJob(id, { status: "writing", note: null });
  const frames: string[] = Array.isArray(job.frames) ? job.frames : [];
  const imgs: any[] = [];
  for (const [i, p] of frames.entries()) {
    const { data } = await db.storage.from("pics").download(p);
    if (!data) continue;
    const b = new Uint8Array(await data.arrayBuffer());
    let s = ""; for (let k = 0; k < b.length; k += 0x8000) s += String.fromCharCode(...b.subarray(k, k + 0x8000));
    imgs.push({ type: "text", text: `Frame ${i}` }, { type: "image", source: { type: "base64", media_type: "image/webp", data: btoa(s) } });
  }
  const client = new Anthropic({ apiKey: key });
  let out: any;
  try {
    const r: any = await client.beta.messages.create({
      model: MODEL, max_tokens: 12000,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [{ role: "user", content: [{ type: "text", text: PROMPT(text, job.handle || "", frames.length, [...(await drawn())].join(", ")) }, ...imgs] }],
    } as any);
    if (r.stop_reason !== "end_turn") throw new Error(`stop ${r.stop_reason}`);
    out = JSON.parse(r.content.filter((c: any) => c.type === "text").map((c: any) => c.text).join(""));
  } catch (e) {
    await setJob(id, { status: "failed", note: `Claude couldn't write it (${String((e as Error).message || e).slice(0, 120)})` });
    return;
  }
  if (!out.has_method) { await setJob(id, { status: "no_method", note: String(out.why || "").slice(0, 300) }); return; }

  let docId = `r-ig-${slug(out.name)}`;
  for (let k = 2; (await db.from("docs").select("id").eq("id", docId).maybeSingle()).data; k++) docId = `r-ig-${slug(out.name)}-${k}`;
  const base = new Set(BASE.split(", ").map((x) => x.split(":")[0]));
  const ing = (out.ing || []).map((x: any) => {
    const xid = base.has(x.id) ? x.id : "x-" + slug(String(x.id).replace(/^x-/, "") || x.name);
    return base.has(xid) ? [xid, x.amount, x.name] : [xid, x.amount, x.name, x.cat];
  });
  const ids = new Set(ing.map((x: string[]) => x[0]));
  const steps = (out.steps || []).map((s: any) => ({ h: s.h, t: s.t, ...(s.min > 0 ? { min: s.min } : {}), use: (s.use || []).filter((u: string) => ids.has(u)) }));
  const looks = (out.steps || []).map((s: any) => (s.frame >= 0 && frames[s.frame]) ? frames[s.frame] : null);
  const data = {
    name: out.name, title: (out.title || [out.name]).slice(0, 3), cui: out.cui, time: out.time || 30, serves: out.serves || 2,
    ing, steps, alts: [], src: [[job.handle ? `@${job.handle}` : "@reel", "", `https://www.instagram.com/reel/${job.code}/`]],
    covers: job.cover ? { [job.code]: job.cover } : {}, looks, fromReel: true,
  };
  const ins = await db.from("docs").upsert({ id: docId, data, updated_at: now() });
  if (ins.error) { await setJob(id, { status: "failed", note: "Couldn't save the recipe." }); return; }
  await db.from("pic_queue").upsert({ doc_id: docId, dish: out.name, style: out.style, status: "waiting", tries: 0, updated_at: now() });
  // a bowl picture for each ingredient the site has never drawn, made by the same Brave script
  const have = await drawn();
  for (const [xid, , nm] of ing as string[][]) {
    if (base.has(xid) || have.has(xid.slice(2)) || have.has(slug(nm))) continue;
    const { data: known } = await db.from("docs").select("data").eq("id", `i-${xid}`).maybeSingle();
    if (known?.data?.pic || known?.data?.as) continue;
    await db.from("pic_queue").upsert({ doc_id: `i-${xid}`, dish: nm.toLowerCase(), style: "bowl", status: "waiting", tries: 0, updated_at: now() }, { onConflict: "doc_id", ignoreDuplicates: true });
  }
  const unused = frames.filter((p) => !looks.includes(p));
  if (unused.length) await db.storage.from("pics").remove(unused);
  await setJob(id, { status: "done", doc_id: docId, frames: looks.filter(Boolean), note: null });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const jobId = typeof b?.job === "string" ? b.job : "";

  // ---- the worker ----
  if (typeof b?.ticket === "string") {
    const { data: job } = await db.from("reel_jobs").select("*").eq("id", jobId).maybeSingle();
    const fresh = job && Date.now() - new Date(job.updated_at).getTime() < 2 * 3600 * 1000;
    if (!job || !job.ticket_sha || !fresh || b.ticket.length < 30 || (await sha(b.ticket)) !== job.ticket_sha) return json({ error: "bad_ticket" }, 403);
    if (b.action === "get") {
      await setJob(jobId, { status: "working", tries: job.tries + 1, note: null });
      return json({ url: job.url, code: job.code, frames: FRAMES });
    }
    if (b.action === "upload") {
      const name = String(b.name || "");
      if (!/^(cover|f\d{1,2})$/.test(name)) return json({ error: "bad_name" }, 400);
      const s = typeof b.webp === "string" ? b.webp : "";
      if (!s || s.length > 1_500_000) return json({ error: "bad_picture" }, 400);
      const bytes = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
      if (String.fromCharCode(...bytes.slice(8, 12)) !== "WEBP") return json({ error: "not_webp" }, 400);
      const path = `reel-${job.code}-${name}.webp`;
      const up = await db.storage.from("pics").upload(path, bytes, { contentType: "image/webp", upsert: true });
      if (up.error) return json({ error: "upload_failed" }, 502);
      return json({ path });
    }
    if (b.action === "ready") {
      const n = Math.min(Math.max(Number(b.frames) || 0, 0), 40);
      const frames = Array.from({ length: n }, (_, i) => `reel-${job.code}-f${i}.webp`);
      await setJob(jobId, { caption: String(b.caption || "").slice(0, 8000), handle: String(b.handle || "").replace(/^@/, "").slice(0, 60), cover: b.cover ? `reel-${job.code}-cover.webp` : null, frames, ticket_sha: null });
      // @ts-ignore EdgeRuntime is the Supabase runtime
      EdgeRuntime.waitUntil(writeRecipe(jobId, String(b.caption || "")));
      return json({ ok: true });
    }
    if (b.action === "fail") {
      await setJob(jobId, { status: "failed", note: String(b.note || "").slice(0, 300), ticket_sha: null });
      return json({ ok: true });
    }
    return json({ error: "bad_action" }, 400);
  }

  // ---- the owner ----
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const anon = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
  const { data: { user } } = await anon.auth.getUser(token);
  if (!user || (user.email || "").toLowerCase() !== OWNER || user.app_metadata?.provider !== "google") return json({ error: "not_owner" }, 403);

  if (b.action === "start") {
    const url = String(b.url || "").trim(), code = codeOf(url);
    if (!code) return json({ error: "not_a_reel" }, 400);
    const { data: had } = await db.from("reel_jobs").select("id,status,doc_id").eq("code", code).order("created_at", { ascending: false }).limit(1);
    if (had?.[0] && had[0].status !== "failed") return json({ job: had[0].id, status: had[0].status, doc_id: had[0].doc_id, again: true });
    const { data: job, error } = await db.from("reel_jobs").insert({ url: `https://www.instagram.com/reel/${code}/`, code }).select("id").single();
    if (error || !job) return json({ error: "save_failed" }, 500);
    const why = await dispatch(job.id);
    if (why) await setJob(job.id, { note: why });
    return json({ job: job.id, status: "queued", started: !why, why });
  }
  if (b.action === "retry") {
    const { data: job } = await db.from("reel_jobs").select("id,status").eq("id", jobId).maybeSingle();
    if (!job) return json({ error: "unknown_job" }, 404);
    await setJob(jobId, { status: "queued", note: null });
    const why = await dispatch(jobId);
    if (why) await setJob(jobId, { note: why });
    return json({ started: !why, why });
  }
  if (b.action === "method") {
    const text = String(b.text || "").trim();
    const { data: job } = await db.from("reel_jobs").select("id,status,caption").eq("id", jobId).maybeSingle();
    if (!job || job.status !== "no_method") return json({ error: "not_waiting" }, 400);
    if (text.length < 20) return json({ error: "too_short" }, 400);
    // @ts-ignore
    EdgeRuntime.waitUntil(writeRecipe(jobId, `${job.caption || ""}\n\nMethod the owner pasted:\n${text.slice(0, 6000)}`));
    return json({ ok: true });
  }
  if (b.action === "drop") {
    await db.from("reel_jobs").delete().eq("id", jobId).neq("status", "writing");
    return json({ ok: true });
  }
  return json({ error: "bad_action" }, 400);
});
