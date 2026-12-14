-- Kolmers hjemme dashboard: én generel tabel til dashboardets data (rutiner, to do, årshjul, lommepenge,
-- egne aftaler, vagter, madplan, indkøbsliste, indstillinger). Hver række er ét element i en samling.
-- Genbruger families / family_members / is_member() fra Smartfamilie. Allerede kørt på projektet "smartfamilie".
create table if not exists public.home_items (
  family_id uuid not null references public.families(id) on delete cascade,
  collection text not null check (collection ~ '^[a-z_]{1,40}$'),
  id text not null check (length(id) between 1 and 120),
  data jsonb not null default '{}'::jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (family_id, collection, id)
);

create index if not exists home_items_family_updated on public.home_items (family_id, updated_at);

alter table public.home_items enable row level security;

create policy "family home items" on public.home_items
  for all to authenticated
  using (public.is_member(family_id))
  with check (public.is_member(family_id));

alter table public.home_items replica identity full;
alter publication supabase_realtime add table public.home_items;
