begin;
create table public.bmf_web_catalog(id int primary key check(id=1), rev int not null, data jsonb not null);
insert into public.bmf_web_catalog values (1,1,jsonb_build_object('rev',1,'time','14:00','price',array_fill(0,array[33])));
create table public.bmf_web_queue(id text primary key, token_hash text not null unique, created_at timestamptz not null default now(), rev int not null, data jsonb not null);
create index bmf_web_created on public.bmf_web_queue(created_at desc);
alter table public.bmf_web_queue enable row level security;
alter table public.bmf_web_catalog enable row level security;
revoke all on public.bmf_web_queue,public.bmf_web_catalog from anon,authenticated,public;
grant select,insert,update on public.bmf_web_queue,public.bmf_web_catalog to service_role;
create function public.bmf_accept_order(doc jsonb, receipt_key text, expected_rev integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare existing jsonb;
begin
 select data into existing from public.bmf_web_queue where token_hash=receipt_key;
 if found then return existing; end if;
 perform 1 from public.bmf_web_catalog where id=1 and rev=expected_rev for share;
 if not found then return null; end if;
 insert into public.bmf_web_queue(id,token_hash,rev,data) values(doc->>'id',receipt_key,1,doc) on conflict(token_hash) do nothing;
 select data into existing from public.bmf_web_queue where token_hash=receipt_key;
 return existing;
end $$;
revoke all on function public.bmf_accept_order(jsonb,text,integer) from public,anon,authenticated;
grant execute on function public.bmf_accept_order(jsonb,text,integer) to service_role;
commit;
