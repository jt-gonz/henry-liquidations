-- Store chat: customer conversations with the assistant and with staff.
-- Run once, as a whole. Safe to re-run.
--
-- Both tables have RLS on and no policies, so the public key can't read or
-- write any of it. Only the server (service role) can.

begin;

create table if not exists public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  -- bot: the assistant answers. waiting: a person was asked for, and the
  -- assistant still answers. human: staff took over, the assistant is silent.
  status text not null default 'bot' check (status in ('bot', 'waiting', 'human', 'closed')),
  needs_person boolean generated always as (status in ('waiting', 'human')) stored,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  -- The customer's latest message, for the list.
  preview text not null default '',
  -- Page the customer was last on.
  last_page text,
  -- First visit to the cart or checkout after the chat started.
  reached_cart_at timestamptz,
  handoff_at timestamptz,
  human_joined_at timestamptz,
  -- Last time staff had the open chat on screen.
  staff_seen_at timestamptz,
  contact_name text,
  contact_info text,
  -- Written by the assistant once the chat has gone quiet.
  topic text,
  solved boolean,
  unanswered_question text,
  missing_product text,
  summary text,
  labeled_at timestamptz
);
alter table public.chat_conversations enable row level security;

create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.chat_conversations (id) on delete cascade,
  role text not null check (role in ('customer', 'bot', 'staff', 'notice')),
  body text not null check (length(body) between 1 and 8000),
  created_at timestamptz not null default now()
);
alter table public.chat_messages enable row level security;

create index if not exists chat_messages_conversation_idx
  on public.chat_messages (conversation_id, id);
create index if not exists chat_messages_bot_created_idx
  on public.chat_messages (created_at) where role = 'bot';
create index if not exists chat_conversations_list_idx
  on public.chat_conversations (needs_person desc, last_message_at desc);
create index if not exists chat_conversations_created_idx
  on public.chat_conversations (created_at);

comment on table public.chat_conversations is
  'Customer chats from the store. Deleted 12 months after the last message by /api/cron/chats.';

-- Numbers for the chat insights page and the owner report.
create or replace function public.get_chat_stats(period_start timestamptz, period_end timestamptz)
returns json
language sql
stable
set search_path = ''
as $$
  with c as (
    select * from public.chat_conversations
    where created_at >= period_start and created_at < period_end
  )
  select json_build_object(
    'chats', (select count(*) from c),
    'labeled', (select count(*) from c where labeled_at is not null),
    'solved', (select count(*) from c where solved),
    'askedForPerson', (select count(*) from c where handoff_at is not null),
    'personJoined', (select count(*) from c where human_joined_at is not null),
    'medianWaitSeconds', (
      select percentile_cont(0.5) within group (
        order by extract(epoch from human_joined_at - handoff_at))
      from c where human_joined_at >= handoff_at
    ),
    'reachedCart', (select count(*) from c where reached_cart_at is not null),
    'topics', coalesce((
      select json_agg(t) from (
        select topic, count(*) as count from c where topic is not null
        group by topic order by count(*) desc, topic
      ) t), '[]'::json),
    'missingProducts', coalesce((
      select json_agg(m) from (
        select lower(missing_product) as name, count(*) as count from c
        where missing_product is not null
        group by lower(missing_product) order by count(*) desc, name limit 15
      ) m), '[]'::json),
    'unanswered', coalesce((
      select json_agg(u) from (
        select id, unanswered_question as question, created_at from c
        where unanswered_question is not null
        order by created_at desc limit 20
      ) u), '[]'::json)
  );
$$;
revoke all on function public.get_chat_stats(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.get_chat_stats(timestamptz, timestamptz) to service_role;

commit;
