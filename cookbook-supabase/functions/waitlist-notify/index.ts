// Emails the owner when someone joins the cooklikeanadultcuziguessyouareone waitlist. Called by a database webhook on new waitlist rows.
// It looks the row up itself and marks it, so calling it by hand can't send made-up emails or send twice.
import { createClient } from "jsr:@supabase/supabase-js@2";

const OWNER = "ragavpn2005@gmail.com";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("no", { status: 405 });
  let id: number | undefined;
  try { id = (await req.json())?.record?.id; } catch { /* not json */ }
  if (!id) return new Response("no record", { status: 400 });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: row } = await db.from("waitlist").select("id,email,name,created_at,notified").eq("id", id).maybeSingle();
  if (!row || row.notified) return new Response("nothing to send");

  const { count } = await db.from("waitlist").select("id", { count: "exact", head: true });
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "cooklikeanadultcuziguessyouareone <onboarding@resend.dev>",
      to: [OWNER],
      subject: `Waitlist: ${row.email} wants in`,
      text: `${row.name ? row.name + " (" + row.email + ")" : row.email} joined the cooklikeanadultcuziguessyouareone waitlist.\n\nThat's ${count ?? "?"} people on the list so far.`,
    }),
  });
  if (!res.ok) return new Response("email failed: " + (await res.text()), { status: 502 });
  await db.from("waitlist").update({ notified: true }).eq("id", id);
  return new Response("sent");
});
