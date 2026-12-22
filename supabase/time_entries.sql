-- The 30-minute time log. Run this once in the Supabase SQL editor.
-- Until it runs, entries stay on the computer they were typed on, then sync.

begin;

create table public.time_entries (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date        text not null check (date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  start_min   integer not null check (start_min between 0 and 1410 and start_min % 30 = 0),
  text        text not null,
  source      text not null check (source in ('typed', 'tracked')),
  created_at  bigint not null,
  updated_at  bigint not null,
  updated_by  text not null
);

create index time_entries_user_id_idx on public.time_entries (user_id);

alter table public.time_entries enable row level security;

create policy "owner only" on public.time_entries for all to authenticated
  using      (user_id = (select auth.uid()) and (select auth.uid()) = '7cd0dfeb-cf5f-4deb-a5be-2477c24758d0'::uuid)
  with check (user_id = (select auth.uid()) and (select auth.uid()) = '7cd0dfeb-cf5f-4deb-a5be-2477c24758d0'::uuid);

revoke all on public.time_entries from anon;
grant select, insert, update, delete on public.time_entries to authenticated;

alter publication supabase_realtime add table public.time_entries;

commit;
