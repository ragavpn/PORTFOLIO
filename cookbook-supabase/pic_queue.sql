-- Dishes waiting for a Gemini pan picture. The Tampermonkey script in the owner's Brave takes them one at a time
-- through the pic-drop function, which checks a secret token whose hash is kept here (only the service role reads it).
create table if not exists public.pic_queue (
  doc_id text primary key check (char_length(doc_id) between 3 and 120),
  dish text not null check (char_length(dish) between 3 and 600),
  style text not null default 'pan' check (style in ('pan', 'plate', 'glass', 'bowl')),
  status text not null default 'waiting' check (status in ('waiting', 'making', 'done', 'failed')),
  tries int not null default 0,
  note text,
  pic text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.pic_queue enable row level security;
drop policy if exists "only the owner reads the picture queue" on public.pic_queue;
create policy "only the owner reads the picture queue" on public.pic_queue for select to authenticated using (public.is_owner());
drop policy if exists "only the owner adds to the picture queue" on public.pic_queue;
create policy "only the owner adds to the picture queue" on public.pic_queue for insert to authenticated with check (public.is_owner());
drop policy if exists "only the owner changes the picture queue" on public.pic_queue;
create policy "only the owner changes the picture queue" on public.pic_queue for update to authenticated using (public.is_owner()) with check (public.is_owner());

create table if not exists public.app_tokens (
  name text primary key,
  sha256 text not null,
  created_at timestamptz not null default now()
);
alter table public.app_tokens enable row level security;
