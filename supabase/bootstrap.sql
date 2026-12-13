-- Apply to a dedicated Shuttle Clash project. No client role can read rooms.
begin;
create table if not exists public.shuttle_rooms (
  code text primary key check (code ~ '^[A-HJ-KM-NP-Z2-9]{8}$'),
  version integer not null default 0 check (version >= 0),
  expires bigint not null check (expires > 0),
  data jsonb not null check (jsonb_typeof(data) = 'object')
);
create index if not exists shuttle_rooms_expires_idx on public.shuttle_rooms (expires);
alter table public.shuttle_rooms enable row level security;
revoke all on table public.shuttle_rooms from public, anon, authenticated;
grant select, insert, update, delete on table public.shuttle_rooms to service_role;
commit;
