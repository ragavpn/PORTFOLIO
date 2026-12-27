// Reads live mode's answers aloud in the "Belt & Bowl Chef" voice (designed in the owner's ElevenLabs account).
// Owner only, like the kitchen function; the ElevenLabs key lives only in Supabase secrets.
import { createClient } from "npm:@supabase/supabase-js@2";

const OWNER = "ragavpn2005@gmail.com";
const VOICE = "Acz5bN84euHCCR49dAEt";
const MODEL = "eleven_flash_v2_5";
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
  if (!user || (user.email || "").toLowerCase() !== OWNER || user.app_metadata?.provider !== "google") return json({ error: "not_owner" }, 403);

  const key = Deno.env.get("ELEVENLABS_API_KEY");
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  if (b?.ping) return json({ ready: !!key });
  if (!key) return json({ error: "no_key" }, 503);
  const text = String(b?.text || "").trim().slice(0, 1200);
  if (!text) return json({ error: "no_text" }, 400);

  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: MODEL }),
  });
  if (!r.ok) return json({ error: r.status === 429 ? "rate_limited" : r.status === 401 ? "bad_key" : "unavailable", status: r.status }, r.status === 429 ? 429 : 502);
  return new Response(r.body, { headers: { ...cors, "Content-Type": "audio/mpeg" } });
});
