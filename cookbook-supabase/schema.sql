-- cooklikeanadultcuziguessyouareone on Supabase. Everyone can read the cookbook; only the owner's signed-in Gmail can change it.
-- The checks below run in the database, so they hold even if someone edits the page's code.

create table if not exists public.docs (
  id text primary key check (char_length(id) between 3 and 120),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()   -- when it came to the site; the sort button reads this
);
alter table public.docs enable row level security;

create or replace function public.is_owner() returns boolean language sql stable set search_path = '' as $$
  select coalesce(lower(auth.jwt() ->> 'email') = 'ragavpn2005@gmail.com' and auth.jwt() -> 'app_metadata' ->> 'provider' = 'google', false)
$$;

drop policy if exists "anyone reads the cookbook" on public.docs;
create policy "anyone reads the cookbook" on public.docs for select to anon, authenticated using (true);
drop policy if exists "only the owner adds" on public.docs;
create policy "only the owner adds" on public.docs for insert to authenticated with check (public.is_owner());
drop policy if exists "only the owner changes" on public.docs;
create policy "only the owner changes" on public.docs for update to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists "only the owner deletes" on public.docs;
create policy "only the owner deletes" on public.docs for delete to authenticated using (public.is_owner());

create table if not exists public.waitlist (
  id bigint generated always as identity primary key,
  email text not null unique check (char_length(email) between 5 and 200 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  name text check (name is null or char_length(name) <= 80),
  created_at timestamptz not null default now(),
  notified boolean not null default false
);
alter table public.waitlist enable row level security;
drop policy if exists "anyone joins the waitlist" on public.waitlist;
create policy "anyone joins the waitlist" on public.waitlist for insert to anon, authenticated with check (notified = false);
drop policy if exists "only the owner reads the waitlist" on public.waitlist;
create policy "only the owner reads the waitlist" on public.waitlist for select to authenticated using (public.is_owner());

-- pictures for the wall and for recipes added by hand
insert into storage.buckets (id, name, public) values ('pics', 'pics', true) on conflict (id) do nothing;
drop policy if exists "only the owner uploads pictures" on storage.objects;
create policy "only the owner uploads pictures" on storage.objects for insert to authenticated with check (bucket_id = 'pics' and public.is_owner());
drop policy if exists "only the owner changes pictures" on storage.objects;
create policy "only the owner changes pictures" on storage.objects for update to authenticated using (bucket_id = 'pics' and public.is_owner());
drop policy if exists "only the owner removes pictures" on storage.objects;
create policy "only the owner removes pictures" on storage.objects for delete to authenticated using (bucket_id = 'pics' and public.is_owner());

-- emails the owner through the waitlist-notify function when someone joins (deployed with verify_jwt off; it re-reads the row itself)
create extension if not exists pg_net with schema extensions;
create or replace function public.waitlist_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := 'https://kuejdhcdirilkotouape.supabase.co/functions/v1/waitlist-notify',
    body := jsonb_build_object('record', jsonb_build_object('id', new.id)),
    headers := '{"Content-Type":"application/json"}'::jsonb
  );
  return new;
end $$;
revoke execute on function public.waitlist_notify() from public, anon, authenticated;
drop trigger if exists waitlist_notify on public.waitlist;
create trigger waitlist_notify after insert on public.waitlist for each row execute function public.waitlist_notify();
