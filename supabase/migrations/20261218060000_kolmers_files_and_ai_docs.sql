-- Vedhæftede filer (billeder/pdf) på kalenderaftaler + eget AI-loft til "Læs for mig".
-- Allerede kørt på projektet "smartfamilie" (2026-12-18).
-- Privat bucket; sti = <family_id>/<fil>. Adgang efter familie-medlemskab (is_member, inkl. hjælpere).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kolmers-files', 'kolmers-files', false, 10485760,
        array['image/jpeg','image/png','image/webp','image/gif','application/pdf'])
on conflict (id) do nothing;

create or replace function public.kolmers_file_family(path text)
 returns uuid language sql immutable set search_path to 'public'
as $$
  select case when split_part(path, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part(path, '/', 1)::uuid end;
$$;

create policy "kolmers files read" on storage.objects for select to authenticated
  using (bucket_id = 'kolmers-files' and public.is_member(public.kolmers_file_family(name)));
create policy "kolmers files insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'kolmers-files' and public.is_member(public.kolmers_file_family(name)));
create policy "kolmers files update" on storage.objects for update to authenticated
  using (bucket_id = 'kolmers-files' and public.is_member(public.kolmers_file_family(name)))
  with check (bucket_id = 'kolmers-files' and public.is_member(public.kolmers_file_family(name)));
create policy "kolmers files delete" on storage.objects for delete to authenticated
  using (bucket_id = 'kolmers-files' and public.is_member(public.kolmers_file_family(name)));

-- Eget månedsloft for "Læs for mig", så det ikke spiser af madforslagene
alter table public.families add column if not exists ai_docs_monthly_cap integer not null default 30;

create or replace function public.claim_ai_docs_use(fid uuid, cap integer)
 returns boolean language plpgsql security definer set search_path to 'public'
as $$
declare m text := to_char(now() at time zone 'Europe/Copenhagen', 'YYYY-MM') || ':docs'; c int;
begin
  insert into ai_usage(family_id, month, count) values (fid, m, 0) on conflict do nothing;
  update ai_usage set count = count + 1 where family_id = fid and month = m and count < cap returning count into c;
  return c is not null;
end $$;

create or replace function public.release_ai_docs_use(fid uuid)
 returns void language sql security definer set search_path to 'public'
as $$
  update ai_usage set count = greatest(count - 1, 0)
  where family_id = fid and month = to_char(now() at time zone 'Europe/Copenhagen', 'YYYY-MM') || ':docs';
$$;

revoke execute on function public.claim_ai_docs_use(uuid, integer) from anon, authenticated, public;
revoke execute on function public.release_ai_docs_use(uuid) from anon, authenticated, public;
