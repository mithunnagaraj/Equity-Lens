create function equitylens_private.check_byok_session() returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(
  select 1 from auth.sessions s join auth.users u on u.id=s.user_id
  where s.user_id=(select auth.uid())
  and s.id::text=(select auth.jwt()->>'session_id')
  and u.email_confirmed_at is not null
  and (s.not_after is null or s.not_after>now())
 );
$$;
revoke all on function equitylens_private.check_byok_session() from public,anon,authenticated;
grant execute on function equitylens_private.check_byok_session() to authenticated;
create function public.check_byok_session() returns boolean language sql stable security invoker set search_path = '' as $$
 select equitylens_private.check_byok_session();
$$;
revoke all on function public.check_byok_session() from public,anon,authenticated;
grant execute on function public.check_byok_session() to authenticated;
