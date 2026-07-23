-- ACPL AI — Supabase schema
-- Run this in your Supabase project: SQL Editor → New query → paste → Run

create table if not exists public.chats (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New chat',
  saved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key,
  chat_id uuid not null references public.chats(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists chats_user_idx on public.chats (user_id, updated_at desc);
create index if not exists messages_chat_idx on public.messages (chat_id, created_at);

-- Row Level Security: each user can only touch their own data
alter table public.chats enable row level security;
alter table public.messages enable row level security;

create policy "own chats" on public.chats
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own messages" on public.messages
  for all using (
    exists (select 1 from public.chats c where c.id = chat_id and c.user_id = auth.uid())
  ) with check (
    exists (select 1 from public.chats c where c.id = chat_id and c.user_id = auth.uid())
  );
