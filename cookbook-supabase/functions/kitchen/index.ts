// Claude for the cookbook's owner. The page runs the conversation and its tools; this function makes one
// Messages API call at a time with the owner's own Anthropic key, which lives only in Supabase secrets.
// Anyone who is not the owner's signed-in Google account gets a 403 before Claude is called.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const OWNER = "ragavpn2005@gmail.com";
const MODEL = "claude-opus-5-6";
const EFFORTS = new Set(["low", "medium", "high"]);
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
  const { data: { user } } = await sb.auth.getUser(token);
  if (!user || (user.email || "").toLowerCase() !== OWNER || user.app_metadata?.provider !== "google") {
    return json({ error: "not_owner" }, 403);
  }

  const key = Deno.env.get("ANTHROPIC_API_KEY");
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  if (body?.ping) return json({ ready: !!key });
  if (!key) return json({ error: "no_key" }, 503);
  if (!Array.isArray(body?.messages) || !body.messages.length) return json({ error: "no_messages" }, 400);

  const client = new Anthropic({ apiKey: key });
  try {
    const r = await client.beta.messages.create({
      model: MODEL,
      max_tokens: Math.min(Number(body.max_tokens) || 8000, 16000),
      thinking: { type: "adaptive" },
      output_config: { effort: EFFORTS.has(body.effort) ? body.effort : "medium" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      ...(typeof body.system === "string" && body.system ? { system: body.system } : {}),
      messages: body.messages,
      ...(Array.isArray(body.tools) && body.tools.length ? { tools: body.tools } : {}),
    } as any);
    return json({ content: r.content, stop_reason: r.stop_reason, stop_details: (r as any).stop_details ?? null });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: "rate_limited" }, 429);
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return json({ error: "bad_key" }, 502);
    if (e instanceof Anthropic.BadRequestError) return json({ error: "bad_request", detail: String((e as Error).message).slice(0, 300) }, 400);
    if (e instanceof Anthropic.APIStatusError) return json({ error: "unavailable", status: e.status }, 502);
    return json({ error: "unavailable" }, 502);
  }
});
