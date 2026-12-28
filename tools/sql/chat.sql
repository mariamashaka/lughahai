-- Barazani / Community Chat: public chat rooms per language. No private messages.
create table public.chat_rooms (
  id uuid primary key default gen_random_uuid(),
  language_id text not null,            -- '*' = a preset room every language has (messages stay per language)
  title_sw text not null check (char_length(btrim(title_sw)) between 1 and 80),
  title_en text not null check (char_length(btrim(title_en)) between 1 and 80),
  desc_sw text not null default '' check (char_length(desc_sw) <= 200),
  desc_en text not null default '' check (char_length(desc_en) <= 200),
  sort int not null default 100,
  created_at timestamptz not null default now()
);
create table public.chat_members (       -- has accepted the rules
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  accepted_at timestamptz not null default now()
);
create table public.chat_bans (          -- blocked from writing by the admin
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.chat_messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.chat_rooms(id) on delete cascade,
  language_id text not null check (language_id <> '*'),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index chat_messages_room on public.chat_messages (room_id, language_id, id desc);
create table public.chat_reports (
  message_id bigint not null references public.chat_messages(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
create table public.chat_requests (
  id bigint generated always as identity primary key,
  language_id text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 3 and 300),
  done boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.chat_rooms enable row level security;
alter table public.chat_members enable row level security;
alter table public.chat_bans enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_reports enable row level security;
alter table public.chat_requests enable row level security;

revoke all on public.chat_rooms, public.chat_members, public.chat_bans, public.chat_messages, public.chat_reports, public.chat_requests from anon, authenticated;
grant select on public.chat_rooms to anon, authenticated;
grant insert, update, delete on public.chat_rooms to authenticated;
grant select, insert (user_id) on public.chat_members to authenticated;
grant select, insert, delete on public.chat_bans to authenticated;
grant select, delete on public.chat_messages to authenticated;
grant insert (room_id, language_id, body) on public.chat_messages to authenticated;
grant select, delete, insert (message_id) on public.chat_reports to authenticated;
grant select, insert (language_id, body), update (done) on public.chat_requests to authenticated;

create policy "Everyone sees rooms" on public.chat_rooms for select using (true);
create policy "Admin manages rooms" on public.chat_rooms for all to authenticated using (is_admin()) with check (is_admin());
create policy "Own membership" on public.chat_members for select to authenticated using (user_id = auth.uid() or is_admin());
create policy "Accept rules" on public.chat_members for insert to authenticated with check (user_id = auth.uid());
create policy "See own ban" on public.chat_bans for select to authenticated using (user_id = auth.uid() or is_admin());
create policy "Admin bans" on public.chat_bans for insert to authenticated with check (is_admin());
create policy "Admin unbans" on public.chat_bans for delete to authenticated using (is_admin());
-- other people's messages are read only through chat_feed()
create policy "Own messages or admin" on public.chat_messages for select to authenticated using (user_id = auth.uid() or is_admin());
create policy "Members write" on public.chat_messages for insert to authenticated with check (
  user_id = auth.uid()
  and exists (select 1 from chat_members m where m.user_id = auth.uid())
  and not exists (select 1 from chat_bans b where b.user_id = auth.uid())
  and exists (select 1 from chat_rooms r where r.id = room_id and r.language_id in ('*', chat_messages.language_id)));
create policy "Admin deletes messages" on public.chat_messages for delete to authenticated using (is_admin());
create policy "Report a message" on public.chat_reports for insert to authenticated with check (user_id = auth.uid());
create policy "Admin reads reports" on public.chat_reports for select to authenticated using (is_admin());
create policy "Admin clears reports" on public.chat_reports for delete to authenticated using (is_admin());
create policy "Ask for a room" on public.chat_requests for insert to authenticated with check (user_id = auth.uid());
create policy "Admin reads requests" on public.chat_requests for select to authenticated using (is_admin());
create policy "Admin closes requests" on public.chat_requests for update to authenticated using (is_admin()) with check (is_admin());

-- What others may see of a person: first name and the face of the game hero. Nothing else.
create function public.chat_feed(p_room uuid, p_language text)
returns table (id bigint, body text, created_at timestamptz, mine boolean, author uuid, name text, gender text, look int)
language sql stable security definer set search_path = public as $$
  select m.id, m.body, m.created_at, m.user_id = auth.uid(),
         case when is_admin() then m.user_id end,
         case when position('@' in coalesce(p.full_name, '')) > 0 then null else nullif(split_part(btrim(p.full_name), ' ', 1), '') end,
         substring(g.value from '"gender"\s*:\s*"([fm])"'),
         substring(g.value from '"look"\s*:\s*([0-2])')::int
  from (select * from chat_messages where room_id = p_room and language_id = p_language order by id desc limit 200) m
  left join profiles p on p.id = m.user_id
  left join game_state g on g.user_id = m.user_id and g.key = 'lh_profile'
  where auth.uid() is not null
  order by m.id
$$;
create function public.chat_reported()
returns table (id bigint, body text, created_at timestamptz, author uuid, full_name text, language_id text, title_en text, reports bigint, blocked boolean)
language sql stable security definer set search_path = public as $$
  select m.id, m.body, m.created_at, m.user_id, p.full_name, m.language_id, r.title_en, count(*),
         exists (select 1 from chat_bans b where b.user_id = m.user_id)
  from chat_reports x
  join chat_messages m on m.id = x.message_id
  join chat_rooms r on r.id = m.room_id
  left join profiles p on p.id = m.user_id
  where is_admin()
  group by m.id, p.full_name, r.title_en
  order by max(x.created_at) desc
$$;
revoke all on function public.chat_feed(uuid, text), public.chat_reported() from public, anon;
grant execute on function public.chat_feed(uuid, text), public.chat_reported() to authenticated;

insert into public.chat_rooms (language_id, title_sw, title_en, desc_sw, desc_en, sort) values
  ('*', 'Jitambulishe', 'Introduce yourself', 'Wewe ni nani, unatoka wapi, kwa nini unajifunza', 'Who you are, where you are from, why you are learning', 1),
  ('*', 'Tujifunze', 'Let’s learn together', '«Unasemaje…?», maswali na majaribio yako', '“How do you say…?”, questions and your own tries', 2),
  ('*', 'Chakula na mila', 'Food and customs', 'Ulipika nini? Bibi alifanyaje?', 'What did you cook? How did grandma do it?', 3);
