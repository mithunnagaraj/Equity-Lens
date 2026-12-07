-- Private bounded snapshot workspace. Additive, no existing row changes.
create table public.workspace_items (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 slot integer not null check(slot between 1 and 100),
 kind text not null check(kind in ('holding','watch')),
 list_name text not null check(char_length(list_name) between 1 and 60),
 symbol text not null check(symbol ~ '^[A-Z0-9][A-Z0-9.-]{0,11}$'),
 exchange text not null check(char_length(exchange) between 1 and 40),
 currency text not null check(currency in ('USD','CAD')),
 asset_type text not null check(asset_type in ('equity','etf','other')),
 sector text not null default 'Unknown' check(char_length(sector) between 1 and 60),
 quantity numeric(15,6) check(quantity > 0 and quantity <= 100000000),
 cost_total numeric(15,2) check(cost_total >= 0 and cost_total <= 100000000000),
 price numeric(15,6) check(price > 0 and price <= 10000000),
 price_date date,
 price_source text check(char_length(price_source) between 1 and 160),
 target_price numeric(15,6) check(target_price > 0 and target_price <= 10000000),
 direction text check(direction in ('above','below')),
 thesis text not null default '' check(char_length(thesis)<=2000),
 review_date date,
 updated_at timestamptz not null default now(),
 primary key(user_id,slot),
 unique(user_id,kind,list_name,symbol,exchange,currency),
 check((kind='holding' and quantity is not null) or (kind='watch' and quantity is null and cost_total is null)),
 check((price is null and price_date is null and price_source is null) or (price is not null and price_date is not null and price_source is not null)),
 check((target_price is null and direction is null) or (target_price is not null and direction is not null))
);
alter table public.workspace_items enable row level security;
revoke all on public.workspace_items from public,anon,authenticated;
grant select,insert,update,delete on public.workspace_items to authenticated;
create policy workspace_own_verified on public.workspace_items for all to authenticated
using (user_id=(select auth.uid()) and (select public.check_byok_session()))
with check (user_id=(select auth.uid()) and (select public.check_byok_session()));
create trigger workspace_updated_at before update on public.workspace_items for each row execute function equitylens_private.set_updated_at();
