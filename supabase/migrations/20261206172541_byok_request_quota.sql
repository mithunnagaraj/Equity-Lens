create table equitylens_private.byok_quota (
 user_id uuid primary key references auth.users(id) on delete cascade,
 quota_day date not null,
 request_count integer not null check(request_count between 1 and 20)
);
alter table equitylens_private.byok_quota enable row level security;
revoke all on equitylens_private.byok_quota from public, anon, authenticated;
create function equitylens_private.consume_byok_quota() returns boolean
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); s uuid; accepted integer;
begin
 if u is null then return false; end if;
 s := nullif(auth.jwt()->>'session_id','')::uuid;
 if s is null or not exists(select 1 from auth.sessions where id=s and user_id=u) then return false; end if;
 if not exists(select 1 from auth.users where id=u and email_confirmed_at is not null) then return false; end if;
 insert into equitylens_private.byok_quota(user_id,quota_day,request_count)
 values(u,(now() at time zone 'UTC')::date,1)
 on conflict(user_id) do update set
 quota_day=excluded.quota_day,
 request_count=case when equitylens_private.byok_quota.quota_day=excluded.quota_day then equitylens_private.byok_quota.request_count+1 else 1 end
 where equitylens_private.byok_quota.quota_day<>excluded.quota_day or equitylens_private.byok_quota.request_count<20
 returning request_count into accepted;
 return accepted is not null;
end $$;
revoke all on function equitylens_private.consume_byok_quota() from public,anon,authenticated;
grant usage on schema equitylens_private to authenticated;
grant execute on function equitylens_private.consume_byok_quota() to authenticated;
create function public.consume_byok_quota() returns boolean language sql security invoker set search_path = '' as $$ select equitylens_private.consume_byok_quota(); $$;
revoke all on function public.consume_byok_quota() from public,anon,authenticated;
grant execute on function public.consume_byok_quota() to authenticated;
