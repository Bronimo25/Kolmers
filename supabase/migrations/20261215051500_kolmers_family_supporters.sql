-- Hjælpere (support): en bruger kan få adgang til en anden families tavle med familiekoden,
-- uden at blive medlem eller vises som person. Familiens medlemmer kan se og fjerne hjælpere.
-- Allerede kørt på projektet "smartfamilie".
create table if not exists public.family_supporters (
  family_id uuid not null references public.families(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now(),
  primary key (family_id, user_id)
);
alter table public.family_supporters enable row level security;

create or replace function public.is_member(fid uuid)
 returns boolean language sql stable security definer set search_path to 'public'
as $$
  select exists(select 1 from public.family_members where family_id = fid and user_id = auth.uid())
      or exists(select 1 from public.family_supporters where family_id = fid and user_id = auth.uid());
$$;

create policy "see supporters" on public.family_supporters
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_member(family_id));

create policy "remove supporters" on public.family_supporters
  for delete to authenticated
  using (user_id = (select auth.uid()) or exists(select 1 from public.family_members m where m.family_id = family_supporters.family_id and m.user_id = (select auth.uid())));

create or replace function public.support_family(code text, member_name text)
 returns uuid language plpgsql security definer set search_path to 'public'
as $$
declare fid uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select id into fid from families where invite_code = upper(trim(code));
  if fid is null then raise exception 'invalid_code'; end if;
  if exists(select 1 from family_members where family_id = fid and user_id = auth.uid()) then return fid; end if;
  insert into family_supporters(family_id, user_id, display_name) values (fid, auth.uid(), trim(member_name))
    on conflict (family_id, user_id) do update set display_name = excluded.display_name;
  return fid;
end $$;

revoke execute on function public.support_family(text, text) from anon, public;
grant execute on function public.support_family(text, text) to authenticated;
