-- Accounts and saved projects for TDR Scaffold Estimator.
-- Run once in the SQL editor of a NEW Supabase project (not Broscience).
-- The browser uses the publishable key only. Row level security is the lock.
-- companies, company_members, and company_invites are a stub for a later
-- Yard plan with invite links. There is no UI for them yet.

create extension if not exists pgcrypto;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

revoke all on function public.touch_updated_at() from public;
grant execute on function public.touch_updated_at() to authenticated;

-- ------------------------------------------------------------------
-- Projects. The signed-in user can see and change only their rows.
-- ------------------------------------------------------------------

create table public.projects (
    id uuid primary key default gen_random_uuid(),
    owner uuid not null references auth.users (id) on delete cascade,
    name text not null default 'Untitled',
    client text not null default '',
    site text not null default '',
    data jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint projects_name_length check (char_length(name) between 1 and 200)
);

create index projects_owner_updated_idx
    on public.projects (owner, updated_at desc);

create trigger projects_touch_updated_at
    before update on public.projects
    for each row execute function public.touch_updated_at();

alter table public.projects enable row level security;

revoke all on table public.projects from public, anon, authenticated;
grant select, insert, update, delete on table public.projects to authenticated;

create policy projects_select_own
    on public.projects
    for select
    to authenticated
    using (owner = auth.uid());

create policy projects_insert_own
    on public.projects
    for insert
    to authenticated
    with check (owner = auth.uid());

create policy projects_update_own
    on public.projects
    for update
    to authenticated
    using (owner = auth.uid())
    with check (owner = auth.uid());

create policy projects_delete_own
    on public.projects
    for delete
    to authenticated
    using (owner = auth.uid());

-- ------------------------------------------------------------------
-- Company / team stub. No app screen writes these yet.
-- ------------------------------------------------------------------

create table public.companies (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    created_by uuid not null references auth.users (id) on delete cascade,
    created_at timestamptz not null default now(),
    constraint companies_name_length check (char_length(name) between 1 and 200)
);

create table public.company_members (
    company_id uuid not null references public.companies (id) on delete cascade,
    user_id uuid not null references auth.users (id) on delete cascade,
    role text not null default 'member',
    created_at timestamptz not null default now(),
    primary key (company_id, user_id),
    constraint company_members_role check (role in ('owner', 'member'))
);

create table public.company_invites (
    id uuid primary key default gen_random_uuid(),
    company_id uuid not null references public.companies (id) on delete cascade,
    email text not null,
    token text not null unique,
    created_by uuid not null references auth.users (id) on delete cascade,
    created_at timestamptz not null default now(),
    accepted_at timestamptz
);

alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.company_invites enable row level security;

revoke all on table public.companies from public, anon, authenticated;
revoke all on table public.company_members from public, anon, authenticated;
revoke all on table public.company_invites from public, anon, authenticated;

grant select, insert, update, delete on table public.companies to authenticated;
grant select, insert, update, delete on table public.company_members to authenticated;
grant select, insert, update, delete on table public.company_invites to authenticated;

create policy companies_select_own
    on public.companies
    for select
    to authenticated
    using (created_by = auth.uid());

create policy companies_insert_own
    on public.companies
    for insert
    to authenticated
    with check (created_by = auth.uid());

create policy companies_update_own
    on public.companies
    for update
    to authenticated
    using (created_by = auth.uid())
    with check (created_by = auth.uid());

create policy companies_delete_own
    on public.companies
    for delete
    to authenticated
    using (created_by = auth.uid());

create policy company_members_select_own
    on public.company_members
    for select
    to authenticated
    using (
        user_id = auth.uid()
        or exists (
            select 1 from public.companies c
            where c.id = company_id and c.created_by = auth.uid()
        )
    );

create policy company_members_insert_owner
    on public.company_members
    for insert
    to authenticated
    with check (
        exists (
            select 1 from public.companies c
            where c.id = company_id and c.created_by = auth.uid()
        )
    );

create policy company_members_delete_owner
    on public.company_members
    for delete
    to authenticated
    using (
        exists (
            select 1 from public.companies c
            where c.id = company_id and c.created_by = auth.uid()
        )
    );

create policy company_invites_select_owner
    on public.company_invites
    for select
    to authenticated
    using (
        exists (
            select 1 from public.companies c
            where c.id = company_id and c.created_by = auth.uid()
        )
    );

create policy company_invites_insert_owner
    on public.company_invites
    for insert
    to authenticated
    with check (
        created_by = auth.uid()
        and exists (
            select 1 from public.companies c
            where c.id = company_id and c.created_by = auth.uid()
        )
    );

create policy company_invites_delete_owner
    on public.company_invites
    for delete
    to authenticated
    using (
        exists (
            select 1 from public.companies c
            where c.id = company_id and c.created_by = auth.uid()
        )
    );
