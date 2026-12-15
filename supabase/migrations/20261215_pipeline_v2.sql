-- Jalankan sesudah schema.sql pada proyek PALOMBA. Kompatibel dengan scraper V1.
begin;

create table if not exists public.events (
    id uuid primary key default gen_random_uuid(),
    source_url text not null,
    name text not null,
    unique (source_url, name)
);

alter table public.competitions
    add column if not exists event_id uuid references public.events(id) on delete set null,
    add column if not exists poster_slide int check (poster_slide > 0),
    add column if not exists poster_locked boolean not null default false,
    add column if not exists organizer_ig text,
    add column if not exists details jsonb not null default '{}',
    add column if not exists published boolean not null default true,
    add column if not exists updated_at timestamptz;
-- Jangan tampilkan waktu migrasi sebagai waktu pembaruan data lama.
update public.competitions set updated_at=created_at where updated_at is null;
alter table public.competitions alter column updated_at set default now();
drop policy if exists "Public can read competitions" on public.competitions;
create policy "Public can read competitions" on public.competitions for select
    using (published and deadline >= (now() at time zone 'Asia/Jakarta')::date);
drop policy if exists palomba_published_only on public.competitions;
create policy palomba_published_only on public.competitions as restrictive for select to anon,authenticated
    using (published and deadline >= (now() at time zone 'Asia/Jakarta')::date);
revoke all on public.scrape_logs from anon,authenticated;
grant select (status, executed_at, run_date, items_added, items_deleted) on public.scrape_logs to anon,authenticated;
grant select,insert,update,delete on public.competitions, public.scrape_logs to service_role;
create index if not exists competitions_event_idx on public.competitions(event_id);
alter table public.competitions drop constraint if exists competitions_biaya_check;
alter table public.competitions add constraint competitions_biaya_check
    check (biaya in ('Gratis','Berbayar','Belum diketahui'));

-- Editor lokal lama juga memakai nama manual-*.jpg.
update public.competitions set poster_locked = true
where poster_path like 'manual-%' and not poster_locked;

create or replace function public.palomba_poster_update() returns trigger
language plpgsql set search_path = public as $$
begin
    if new.poster_path is distinct from old.poster_path or new.poster_url is distinct from old.poster_url then
        if new.poster_path like 'manual-%' then
            new.poster_locked := true;
            new.poster_slide := null;
        elsif old.poster_locked then
            raise exception 'Poster dikunci admin';
        end if;
    end if;
    new.updated_at := now();
    return new;
end;
$$;
drop trigger if exists palomba_poster_update on public.competitions;
create trigger palomba_poster_update before update on public.competitions
for each row execute function public.palomba_poster_update();

create table if not exists public.raw_posts (
    id uuid primary key default gen_random_uuid(),
    link_ig text not null unique,
    payload jsonb not null,
    captured_at timestamptz not null default now(),
    expires_at timestamptz not null default (now() + interval '30 days')
);
create index if not exists raw_posts_expiry_idx on public.raw_posts(expires_at);

create table if not exists public.extraction_jobs (
    id uuid primary key default gen_random_uuid(),
    post_id uuid not null references public.raw_posts(id) on delete cascade,
    -- Satu pekerjaan extract dan satu pekerjaan publish per cabang.
    branch text not null default '',
    candidate jsonb,
    engine text,
    status text not null default 'pending'
        check (status in ('pending','running','retry','done','duplicate','rejected','review')),
    attempts int not null default 0,
    available_at timestamptz not null default now(),
    claim_id uuid,
    reason text,
    updated_at timestamptz not null default now(),
    unique (post_id, branch),
    check ((branch = '') = (candidate is null))
);
create index if not exists jobs_pending_idx on public.extraction_jobs(available_at)
    where status in ('pending','running','retry');

create table if not exists public.scrape_runs (
    id uuid primary key default gen_random_uuid(),
    run_date date not null,
    mode text not null check (mode in ('daily','manual','retry')),
    started_at timestamptz not null default now(),
    finished_at timestamptz,
    discovery_complete boolean not null default false,
    completed_sources text[] not null default '{}',
    discovery_until timestamptz,
    status text not null default 'running' check (status in ('running','partial','success','failed')),
    stats jsonb not null default '{}'
);
create index if not exists scrape_runs_date_idx on public.scrape_runs(run_date,mode);

create table if not exists public.api_usage (
    id bigint generated always as identity primary key,
    created_at timestamptz not null default now(),
    provider text not null,
    model text,
    status_code int,
    input_tokens int,
    output_tokens int,
    reserved_units numeric(10,5) not null default 0
);
create index if not exists api_usage_period_idx on public.api_usage(provider,created_at);

create table if not exists public.sources (
    name text primary key,
    state text not null check(state in ('pending','active','paused')),
    updated_at timestamptz not null default now()
);
insert into public.sources(name,state) values ('hashtag','active'),('akun','active'),('serper','active'),
    ('ctftime.org','paused'),('codeforces.com','paused'),('devpost.com','paused'),
    ('kaggle.com','paused'),('unstop.com','paused'),('hackerearth.com','paused')
    on conflict do nothing;

create table if not exists public.leads (
    url text primary key,
    title text not null,
    domain text not null,
    created_at timestamptz not null default now()
);
create table if not exists public.admin_actions (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    request_id text unique,
    actor text not null,
    action text not null,
    target text,
    note text,
    result text not null default 'running'
);
create table if not exists public.competition_evidence (
    competition_id uuid references public.competitions on delete cascade,
    source_url text not null,
    verified boolean not null default false,
    observed_at timestamptz not null default now(),
    primary key(competition_id,source_url)
);
create table if not exists public.poster_cleanup (
    path text primary key,
    queued_at timestamptz not null default now()
);
create or replace function public.palomba_removed() returns trigger
language plpgsql set search_path = public as $$
begin
    if old.poster_path is not null then
        insert into poster_cleanup(path) values(old.poster_path) on conflict do nothing;
    end if;
    return old;
end;
$$;
drop trigger if exists palomba_removed on public.competitions;
create trigger palomba_removed after delete on public.competitions for each row execute function public.palomba_removed();

-- Hanya event yang punya lomba yang boleh terlihat oleh pengunjung.
do $$
declare t text;
begin
    foreach t in array array['raw_posts','extraction_jobs','scrape_runs','events','api_usage','sources','admin_actions','competition_evidence','poster_cleanup','leads'] loop
        execute format('alter table public.%I enable row level security',t);
        execute format('revoke all on public.%I from public, anon, authenticated',t);
        execute format('grant select,insert,update,delete on public.%I to service_role',t);
    end loop;
end;
$$;
grant usage, select on sequence public.api_usage_id_seq to service_role;
grant select on public.events to anon,authenticated;
drop policy if exists "Public events with competitions" on public.events;
create policy "Public events with competitions" on public.events for select
    using (exists (select 1 from public.competitions c where c.event_id = events.id and c.published and c.deadline >= (now() at time zone 'Asia/Jakarta')::date));

create or replace function public.palomba_enqueue() returns trigger
language plpgsql set search_path = public as $$
begin
    insert into extraction_jobs(post_id) values(new.id);
    return new;
end;
$$;
drop trigger if exists palomba_enqueue on public.raw_posts;
create trigger palomba_enqueue after insert on public.raw_posts
for each row execute function public.palomba_enqueue();

-- Klaim kedaluwarsa setelah 15 menit jika runner berhenti.
create or replace function public.palomba_discovery_lock(p_id uuid) returns boolean
language plpgsql set search_path = public as $$
begin
    perform pg_advisory_xact_lock(hashtext('palomba-discovery'));
    if exists(select from scrape_runs where status='running' and discovery_until>now()) then
        return false;
    end if;
    update scrape_runs set discovery_until=now()+interval '60 minutes'
        where id=p_id and mode='daily' and status='running';
    return found;
end;
$$;

create or replace function public.palomba_claim(p_link text default null, p_started timestamptz default now())
returns jsonb language plpgsql set search_path = public as $$
declare j extraction_jobs%rowtype;
begin
    update extraction_jobs set status='review', claim_id=null, reason='Batas percobaan saat runner berhenti',
        updated_at=now() where status='running' and attempts >= 4 and available_at <= now();
    select q.* into j from extraction_jobs q join raw_posts p on p.id=q.post_id
    where p.expires_at > now() and (p_link is null or p.link_ig=p_link)
      and q.status in ('pending','retry','running') and q.available_at <= now()
      and q.attempts < 4
      and (q.status <> 'retry' or q.updated_at <= p_started)
    order by (q.branch = ''), q.available_at, q.id
    limit 1 for update of q skip locked;
    if not found then return null; end if;
    update extraction_jobs set status='running', claim_id=gen_random_uuid(), attempts=attempts+1,
        available_at=now()+interval '15 minutes', updated_at=now()
    where id=j.id returning * into j;
    return to_jsonb(j) || jsonb_build_object('post',(select payload from raw_posts where id=j.post_id));
end;
$$;

-- Pekerjaan induk dan semua cabang disimpan dalam satu transaksi.
create or replace function public.palomba_finish(
    p_id uuid, p_claim uuid, p_status text, p_reason text, p_engine text, p_children jsonb
) returns boolean language plpgsql set search_path = public as $$
declare j extraction_jobs%rowtype;
begin
    select * into j from extraction_jobs where id=p_id and claim_id=p_claim and status='running' for update;
    if not found then return false; end if;
    if p_status not in ('done','rejected','duplicate','retry','review') then raise exception 'Invalid state'; end if;
    if j.branch='' and p_status='done' then
        insert into extraction_jobs(post_id,branch,candidate,engine,status,reason)
        select j.post_id, child->>'key', child->'data', p_engine,
            case when child->>'issue' is null then 'pending' else 'review' end, child->>'issue'
        from jsonb_array_elements(p_children) child;
    end if;
    update extraction_jobs set status=case when p_status='retry' and attempts>=4 then 'review' else p_status end,
        reason=left(p_reason,400), engine=p_engine, claim_id=null, updated_at=now(),
        available_at=now()+interval '10 minutes' * greatest(1,attempts)
    where id=j.id;
    return true;
end;
$$;

create or replace function public.palomba_reserve(
    p_provider text, p_start timestamptz, p_amount numeric, p_limit numeric
) returns boolean language plpgsql set search_path = public as $$
declare used numeric;
begin
    if p_provider not in ('apify-discovery','apify-manual','serper','gemini') or p_amount<=0 or p_limit<=0 then
        raise exception 'Invalid budget';
    end if;
    perform pg_advisory_xact_lock(hashtext(p_provider));
    select coalesce(sum(reserved_units),0) into used from api_usage
      where provider=p_provider and created_at>=p_start;
    if used+p_amount > p_limit then return false; end if;
    insert into api_usage(provider,reserved_units) values(p_provider,p_amount);
    return true;
end;
$$;

create or replace function public.palomba_queue_counts(p_link text default null, p_started timestamptz default now())
returns jsonb language sql stable set search_path = public as $$
    select jsonb_build_object(
        'pending',count(*) filter(where q.status in ('pending','retry','running')),
        'new_reviews',count(*) filter(where q.status='review' and q.updated_at >= p_started),
        'review',count(*) filter(where q.status='review'))
    from extraction_jobs q join raw_posts p on p.id=q.post_id
    where p.expires_at>now() and (p_link is null or p.link_ig=p_link);
$$;

create or replace function public.palomba_purge() returns void
language plpgsql set search_path = public as $$
begin
    update scrape_runs set status='failed', finished_at=now()
        where status='running' and started_at < now()-interval '90 minutes';
    delete from raw_posts where expires_at <= now();
    -- Pertahankan event yang sengaja dibuat admin sebelum cabang ditambahkan.
    delete from leads where created_at < now()-interval '30 days';
    delete from api_usage where created_at < now()-interval '90 days';
end;
$$;

do $$
declare fn regprocedure;
begin
    foreach fn in array array[
        'public.palomba_discovery_lock(uuid)'::regprocedure,
        'public.palomba_claim(text,timestamptz)'::regprocedure,
        'public.palomba_finish(uuid,uuid,text,text,text,jsonb)'::regprocedure,
        'public.palomba_reserve(text,timestamptz,numeric,numeric)'::regprocedure,
        'public.palomba_queue_counts(text,timestamptz)'::regprocedure,
        'public.palomba_purge()'::regprocedure,
        'public.palomba_enqueue()'::regprocedure,
        'public.palomba_removed()'::regprocedure,
        'public.palomba_poster_update()'::regprocedure
    ] loop
        execute format('revoke execute on function %s from public, anon, authenticated',fn);
        execute format('grant execute on function %s to service_role',fn);
    end loop;
end;
$$;
notify pgrst, 'reload schema';
commit;
