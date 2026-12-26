-- The habit tracker. Run this once in the Supabase SQL editor.
-- Until it runs, habits stay on the computer they were made on, then sync.

begin;

create table public.habits (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null,
  color       text not null,
  days        integer not null check (days between 1 and 127),
  done        text[] not null default '{}',
  created_at  bigint not null,
  updated_at  bigint not null,
  updated_by  text not null
);

create index habits_user_id_idx on public.habits (user_id);

alter table public.habits enable row level security;

create policy "owner only" on public.habits for all to authenticated
  using      (user_id = (select auth.uid()) and (select auth.uid()) = '7cd0dfeb-cf5f-4deb-a5be-2477c24758d0'::uuid)
  with check (user_id = (select auth.uid()) and (select auth.uid()) = '7cd0dfeb-cf5f-4deb-a5be-2477c24758d0'::uuid);

revoke all on public.habits from anon;
grant select, insert, update, delete on public.habits to authenticated;

commit;
