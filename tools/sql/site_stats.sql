-- Публичные итоговые числа для главной страницы (уже применено в базе). Только количества, без личных данных.
-- languages: языки, в которых есть хотя бы одна записанная фраза
-- learners:  телефоны, на которых пройден урок
-- team:      люди с ролью contributor/moderator/admin или с записями; каждый человек считается один раз
create or replace function public.site_stats()
returns json language sql stable security definer set search_path to ''
as $$
  select json_build_object(
    'languages', (select count(distinct s.language_id) from public.phrase_responses r join public.submissions s on s.id = r.submission_id
                   where coalesce(r.translation, '') <> '' or r.audio_url is not null),
    'learners',  (select count(*) from public.learners),
    'team',      (select count(distinct person) from (
                    select u.user_id::text as person from public.user_roles u
                     where u.status = 'approved' and u.role in ('contributor', 'moderator', 'admin')
                    union
                    select coalesce(sp.user_id::text, sp.id::text) from public.speakers sp
                     where exists (select 1 from public.phrase_responses r join public.submissions s on s.id = r.submission_id
                                    where coalesce(r.speaker_id, s.speaker_id) = sp.id
                                      and (coalesce(r.translation, '') <> '' or r.audio_url is not null))
                  ) t)
  );
$$;
revoke all on function public.site_stats() from public;
grant execute on function public.site_stats() to anon, authenticated;
