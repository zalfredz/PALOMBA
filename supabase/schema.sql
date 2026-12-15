-- ============================================================
-- PALOMBA (PACIL LOMBA) - Supabase Database & Storage Schema
-- Run this SQL in Supabase Dashboard -> SQL Editor
-- ============================================================

-- 1. Competitions Table
create table if not exists public.competitions (
    id uuid primary key default gen_random_uuid(),
    nama_lomba text not null,
    penyelenggara text not null,
    kategori text not null check (
        kategori in ('IT & Tech', 'Business', 'Esai & KTI', 'Poster & Infografis', 'Lainnya')
    ),
    tags text[] not null default '{}' check (
        tags <@ array[
            'Hackathon & Dev', 'UI/UX', 'Data & AI', 'CTF & Cyber', 'Competitive Prog',
            'Business Case', 'Business Plan', 'Marketing & Branding',
            'Esai', 'KTI & Paper',
            'Poster', 'Infografis',
            'Debat & Speech', 'Video & Foto', 'Desain & Seni'
        ]::text[]
    ),
    peserta text[] not null default '{}' check (
        peserta <@ array['Pelajar/SMA', 'Mahasiswa', 'Umum']::text[]
    ),
    biaya text not null check (biaya in ('Gratis', 'Berbayar')),
    deadline date not null,
    link_ig text not null,
    poster_url text,
    poster_path text,
    posted_at timestamptz,
    created_at timestamptz not null default now()
);

-- Indexes for fast filtering, sorting, and cleanup
create index if not exists idx_competitions_deadline on public.competitions (deadline);
create index if not exists idx_competitions_kategori on public.competitions (kategori);
create index if not exists idx_competitions_biaya on public.competitions (biaya);
create index if not exists idx_competitions_created_at on public.competitions (created_at desc);

-- Dedup lomba yang sama dari post berbeda (repost akun lain): nama ternormalisasi + deadline.
-- Normalisasi harus identik dengan storage.name_key() di scraper: lowercase, buang semua selain a-z0-9.
alter table public.competitions
    add column if not exists nama_key text
    generated always as (regexp_replace(lower(nama_lomba), '[^a-z0-9]', '', 'g')) stored;
create unique index if not exists uq_competitions_nama_key_deadline
    on public.competitions (nama_key, deadline);

-- Satu post IG bisa berisi beberapa lomba: unik per (link_ig, nama_key), bukan per link_ig.
-- nama_key dibuat di atas. DB lama punya constraint unik link_ig dari versi sebelumnya; dibuang di sini.
alter table public.competitions drop constraint if exists competitions_link_ig_key;
create unique index if not exists uq_competitions_link_nama on public.competitions (link_ig, nama_key);

-- Migrasi kategori (Des 2026): Case / Bisnis -> Business, Desain & Seni -> Poster & Infografis, label lain -> Lainnya.
-- Aman dijalankan ulang di DB lama.
alter table public.competitions drop constraint if exists competitions_kategori_check;
update public.competitions set kategori = 'Business' where kategori in ('Case', 'Bisnis');
update public.competitions set kategori = 'Poster & Infografis' where kategori = 'Desain & Seni';
update public.competitions set kategori = 'Lainnya'
    where kategori not in ('IT & Tech', 'Business', 'Esai & KTI', 'Poster & Infografis', 'Lainnya');
alter table public.competitions add constraint competitions_kategori_check
    check (kategori in ('IT & Tech', 'Business', 'Esai & KTI', 'Poster & Infografis', 'Lainnya'));

-- Kolom sub-tag (tags) + GIN index + backfill ringan untuk data lama yang belum punya tags.
alter table public.competitions
    add column if not exists tags text[] not null default '{}';
alter table public.competitions drop constraint if exists competitions_tags_check;
alter table public.competitions add constraint competitions_tags_check
    check (
        tags <@ array[
            'Hackathon & Dev', 'UI/UX', 'Data & AI', 'CTF & Cyber', 'Competitive Prog',
            'Business Case', 'Business Plan', 'Marketing & Branding',
            'Esai', 'KTI & Paper',
            'Poster', 'Infografis',
            'Debat & Speech', 'Video & Foto', 'Desain & Seni'
        ]::text[]
    );
create index if not exists idx_competitions_tags on public.competitions using gin (tags);

-- Backfill ringan untuk baris lama yang tags-nya masih kosong berdasarkan judul & kategori.
update public.competitions
set tags = array_remove(array[
    case when kategori = 'IT & Tech' and nama_lomba ~* '(ui\s*/?\s*ux|ux\s*design|product\s*design)' then 'UI/UX' end,
    case when kategori = 'IT & Tech' and nama_lomba ~* '(data\s*science|data\s*analy|machine\s*learning|deep\s*learning|\bai\b|big\s*data|data\s*mining|datathon)' then 'Data & AI' end,
    case when kategori = 'IT & Tech' and nama_lomba ~* '(\bctf\b|capture\s*the\s*flag|cyber|security|infosec|pentest)' then 'CTF & Cyber' end,
    case when kategori = 'IT & Tech' and nama_lomba ~* '(competitive\s*prog|\bcp\b|algoritma|icpc|coding\s*comp)' then 'Competitive Prog' end,
    case when kategori = 'IT & Tech' and nama_lomba ~* '(hackathon|web\s*dev|app\s*dev|mobile\s*dev|software|game\s*dev|iot|robot)' then 'Hackathon & Dev' end,
    case when kategori = 'Business' and nama_lomba ~* '(marketing|brand|branding|advertis|\bpr\b|copywrit|campaign)' then 'Marketing & Branding' end,
    case when kategori = 'Business' and nama_lomba ~* '(business\s*plan|\bbpc\b|startup|pitch|bmc|entrepre)' then 'Business Plan' end,
    case when kategori = 'Business' and nama_lomba ~* '(business\s*case|\bbcc\b|mini\s*case|case\s*comp|case\s*study|consulting)' then 'Business Case' end,
    case when kategori = 'Esai & KTI' and nama_lomba ~* '(lkti|\bkti\b|karya\s*tulis|paper|ilmiah|olimpiade)' then 'KTI & Paper' end,
    case when kategori = 'Esai & KTI' and nama_lomba ~* '(esai|essay|opini|artikel|cerpen)' then 'Esai' end,
    case when kategori = 'Poster & Infografis' and nama_lomba ~* '(infografis|infographic)' then 'Infografis' end,
    case when kategori = 'Poster & Infografis' and nama_lomba ~* '(poster)' then 'Poster' end,
    case when kategori = 'Lainnya' and nama_lomba ~* '(debat|debate|pidato|speech|orasi|story\s*telling)' then 'Debat & Speech' end,
    case when kategori = 'Lainnya' and nama_lomba ~* '(video|film|short\s*movie|foto|photo|reels|konten|sinematografi)' then 'Video & Foto' end,
    case when kategori = 'Lainnya' and nama_lomba ~* '(ilustrasi|komik|lukis|fashion|desain|design|seni)' then 'Desain & Seni' end
], null)
where cardinality(tags) = 0;

-- Wilayah lomba (asal penyelenggara / tempat lomba). Baris lama otomatis 'Indonesia' sampai di-backfill.
alter table public.competitions
    add column if not exists wilayah text not null default 'Indonesia'
    check (wilayah in ('Indonesia', 'Luar Negeri'));
create index if not exists idx_competitions_wilayah on public.competitions (wilayah);

-- 2. Scrape Logs Table (Idempotent Failsafe Tracking)
create table if not exists public.scrape_logs (
    id uuid primary key default gen_random_uuid(),
    run_date date not null unique,
    status text not null check (status in ('running', 'success', 'failed')),
    items_added integer not null default 0,
    items_deleted integer not null default 0,
    error_message text,
    executed_at timestamptz not null default now()
);

-- 3. Row Level Security (RLS)
alter table public.competitions enable row level security;
alter table public.scrape_logs enable row level security;

-- Public read-only access for competitions (active competitions only, or all for frontend)
drop policy if exists "Public can read competitions" on public.competitions;
create policy "Public can read competitions"
    on public.competitions
    for select
    using (true);

-- Public read-only access for scrape_logs
drop policy if exists "Public can read scrape logs" on public.scrape_logs;
create policy "Public can read scrape logs"
    on public.scrape_logs
    for select
    using (true);

-- Grant eksplisit: project Supabase baru tidak selalu memberi akses Data API otomatis ke tabel buatan SQL.
-- Tulis hanya lewat service_role (scraper), yang melewati RLS.
grant select on public.competitions, public.scrape_logs to anon, authenticated;

-- 4. Storage Bucket for Posters
insert into storage.buckets (id, name, public)
values ('posters', 'posters', true)
on conflict (id) do nothing;

-- Public read policy for posters bucket
drop policy if exists "Public can view posters" on storage.objects;
create policy "Public can view posters"
    on storage.objects
    for select
    using (bucket_id = 'posters');
