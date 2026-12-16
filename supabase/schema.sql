-- ============================================================
-- Asura Comic Web — schema Supabase (Postgres)
-- Chạy trong Supabase Dashboard > SQL Editor, TRƯỚC seed.sql.
-- Mô hình dữ liệu theo bản phác thảo đặc tả (khung source 38292).
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- Người dùng / phân quyền ----------
-- profiles gắn với auth.users của Supabase Auth.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  avatar_url text,                        -- ảnh đại diện (bucket chapter-pages/avatars/... hoặc URL ngoài)
  email text,
  role text not null default 'reader' check (role in ('reader', 'author', 'admin')),
  locked boolean not null default false,
  balance_xu bigint not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- Nội dung ----------
create table if not exists public.authors (
  id text primary key,
  name text not null,
  bio text,
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id text primary key,
  name text not null,
  slug text not null unique
);

create table if not exists public.comics (
  id text primary key,
  slug text not null unique,
  title text not null,
  author_id text references public.authors (id) on delete set null,
  category_ids text[] not null default '{}',
  synopsis text not null default '',
  status text not null default 'pending'
    check (status in ('ongoing', 'completed', 'pending', 'rejected', 'hidden')),
  rating numeric(3,1) not null default 0,
  rating_count int not null default 0,
  views bigint not null default 0,
  hue int not null default 262,          -- màu bìa tự vẽ khi chưa có ảnh bìa
  cover_url text,                        -- ảnh bìa thật (Supabase Storage)
  submitted_by text,                     -- tên người đăng (hoặc uuid profile)
  embedding jsonb,                       -- vector gemini-embedding-001 (768 số) cho tìm kiếm AI
  embedding_updated_at timestamptz,      -- lần tạo embedding gần nhất
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chapters (
  id text primary key,
  comic_id text not null references public.comics (id) on delete cascade,
  number int not null,
  title text not null default '',
  is_premium boolean not null default false,
  views bigint not null default 0,
  page_count int not null default 0,
  source_url text,                       -- URL nguồn khi cào (chống trùng)
  created_at timestamptz not null default now(),
  unique (comic_id, number)
);

create table if not exists public.chapter_pages (
  id uuid primary key default gen_random_uuid(),
  chapter_id text not null references public.chapters (id) on delete cascade,
  page_index int not null,
  image_url text not null,               -- URL ảnh trong Supabase Storage
  unique (chapter_id, page_index)
);

-- ---------- Tương tác ----------
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  chapter_key text not null,             -- '<comic_slug>:<chapter_number>'
  chapter_id text references public.chapters (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  user_name text not null default 'Bạn',
  body text not null,
  likes int not null default 0,
  parent_id uuid references public.comments (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.reactions (
  id uuid primary key default gen_random_uuid(),
  chapter_key text not null,
  user_id uuid references public.profiles (id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  unique (chapter_key, user_id)
);

create table if not exists public.bookmarks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  comic_id text not null references public.comics (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, comic_id)
);

create table if not exists public.reading_history (
  user_id uuid not null references public.profiles (id) on delete cascade,
  comic_id text not null references public.comics (id) on delete cascade,
  last_chapter int not null default 1,
  updated_at timestamptz not null default now(),
  primary key (user_id, comic_id)
);

create table if not exists public.ratings (
  user_id uuid references public.profiles (id) on delete cascade,
  comic_id text not null references public.comics (id) on delete cascade,
  stars int check (stars between 1 and 5),
  created_at timestamptz not null default now(),
  primary key (user_id, comic_id)
);

-- ---------- Thanh toán / doanh thu ----------
create table if not exists public.chapter_unlocks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  chapter_id text not null references public.chapters (id) on delete cascade,
  amount_vnd bigint not null default 0,
  amount_xu bigint not null default 0,   -- xu đã trừ khi mở khóa (flow Premium)
  created_at timestamptz not null default now(),
  primary key (user_id, chapter_id)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  user_name text,
  comic_title text,
  amount_vnd bigint not null,
  amount_xu bigint not null default 0,   -- xu nạp/trừ (flow Premium)
  type text not null check (type in ('unlock', 'topup', 'withdraw')),
  status text not null default 'pending' check (status in ('done', 'pending', 'rejected')),
  gateway_ref text unique,               -- mã giao dịch cổng thanh toán (chống cộng trùng)
  created_at timestamptz not null default now()
);

create table if not exists public.revenues (
  id uuid primary key default gen_random_uuid(),
  comic_id text references public.comics (id) on delete set null,
  author_id text references public.authors (id) on delete set null,
  gross_vnd bigint not null default 0,
  author_share_vnd bigint not null default 0,   -- tỉ lệ chia: đề xuất 70/30, chốt khi vận hành
  platform_share_vnd bigint not null default 0,
  period text,                                  -- ví dụ '2026-12'
  created_at timestamptz not null default now()
);

-- ---------- Chat cộng đồng ----------
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  room text not null default 'global',
  user_id uuid references public.profiles (id) on delete set null,
  user_name text not null default 'Khách',
  body text not null,
  created_at timestamptz not null default now()
);

-- ---------- Tool cào + mail + cấu hình ----------
create table if not exists public.crawl_sources (
  id text primary key,
  name text not null,
  base_url text,
  enabled boolean not null default true,
  schedule text,                          -- cron expression, ví dụ '0 19 * * *'
  created_at timestamptz not null default now()
);

create table if not exists public.crawl_jobs (
  id uuid primary key default gen_random_uuid(),
  source_id text references public.crawl_sources (id) on delete set null,
  comic_id text references public.comics (id) on delete set null,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'done', 'failed')),
  chapters_added int not null default 0,
  chapters_skipped int not null default 0,
  log text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.mail_logs (
  id uuid primary key default gen_random_uuid(),
  subject text not null,
  audience text not null default 'all',
  sent_count int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.announcements (
  id text primary key,
  title text not null,
  body text not null default '',
  created_at timestamptz not null default now()
);

-- ============================================================
-- Row Level Security
-- Nguyên tắc: đọc công khai nội dung đã duyệt; ghi giới hạn theo
-- người dùng đăng nhập; admin (profiles.role='admin') toàn quyền.
-- ============================================================

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and not locked
  );
$$;

alter table public.profiles enable row level security;
alter table public.authors enable row level security;
alter table public.categories enable row level security;
alter table public.comics enable row level security;
alter table public.chapters enable row level security;
alter table public.chapter_pages enable row level security;
alter table public.comments enable row level security;
alter table public.reactions enable row level security;
alter table public.bookmarks enable row level security;
alter table public.reading_history enable row level security;
alter table public.ratings enable row level security;
alter table public.chapter_unlocks enable row level security;
alter table public.payments enable row level security;
alter table public.revenues enable row level security;
alter table public.chat_messages enable row level security;
alter table public.crawl_sources enable row level security;
alter table public.crawl_jobs enable row level security;
alter table public.mail_logs enable row level security;
alter table public.settings enable row level security;
alter table public.announcements enable row level security;

-- Đọc công khai: truyện đã duyệt (ongoing/completed) + chương của chúng
drop policy if exists comics_public_read on public.comics;
create policy comics_public_read on public.comics
  for select using (status in ('ongoing', 'completed') or public.is_admin());

drop policy if exists chapters_public_read on public.chapters;
create policy chapters_public_read on public.chapters
  for select using (
    public.is_admin() or exists (
      select 1 from public.comics c
      where c.id = chapters.comic_id and c.status in ('ongoing', 'completed')
    )
  );

drop policy if exists chapter_pages_public_read on public.chapter_pages;
create policy chapter_pages_public_read on public.chapter_pages
  for select using (
    public.is_admin() or exists (
      select 1 from public.chapters ch
      join public.comics c on c.id = ch.comic_id
      where ch.id = chapter_pages.chapter_id
        and c.status in ('ongoing', 'completed')
        and (not ch.is_premium or exists (
          select 1 from public.chapter_unlocks u
          where u.chapter_id = ch.id and u.user_id = auth.uid()
        ))
    )
  );

-- Đọc công khai các bảng tham chiếu
drop policy if exists authors_public_read on public.authors;
create policy authors_public_read on public.authors for select using (true);
drop policy if exists categories_public_read on public.categories;
create policy categories_public_read on public.categories for select using (true);
drop policy if exists announcements_public_read on public.announcements;
create policy announcements_public_read on public.announcements for select using (true);
drop policy if exists comments_public_read on public.comments;
create policy comments_public_read on public.comments for select using (true);
drop policy if exists reactions_public_read on public.reactions;
create policy reactions_public_read on public.reactions for select using (true);
drop policy if exists chat_public_read on public.chat_messages;
create policy chat_public_read on public.chat_messages for select using (true);
-- settings: anon chỉ đọc key công khai, key còn lại chỉ admin
-- (vá 16/12/2026, xem supabase/fix-rls-2026-12-16.sql)
drop policy if exists settings_public_read on public.settings;
create policy settings_public_read on public.settings
  for select using (
    key in (
      'revenue_split', 'premium_chapter_price_vnd',
      'premium_chapter_price_xu', 'topup_packages'
    )
    or public.is_admin()
  );

-- Ghi: người dùng đăng nhập tự ghi dữ liệu của mình
drop policy if exists comments_insert_own on public.comments;
create policy comments_insert_own on public.comments
  for insert with check (auth.uid() is not null and (user_id = auth.uid() or user_id is null));
drop policy if exists reactions_own on public.reactions;
create policy reactions_own on public.reactions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists bookmarks_own on public.bookmarks;
create policy bookmarks_own on public.bookmarks
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists history_own on public.reading_history;
create policy history_own on public.reading_history
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists ratings_own on public.ratings;
create policy ratings_own on public.ratings
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists chat_insert_own on public.chat_messages;
create policy chat_insert_own on public.chat_messages
  for insert with check (auth.uid() is not null);
drop policy if exists profiles_own on public.profiles;
create policy profiles_own on public.profiles
  for all using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
drop policy if exists payments_own_read on public.payments;
create policy payments_own_read on public.payments
  for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists unlocks_own_read on public.chapter_unlocks;
create policy unlocks_own_read on public.chapter_unlocks
  for select using (user_id = auth.uid() or public.is_admin());

-- Admin toàn quyền trên các bảng quản trị
do $$
declare t text;
begin
  foreach t in array array[
    'authors','categories','comics','chapters','chapter_pages','comments',
    'announcements','payments','revenues','crawl_sources','crawl_jobs',
    'mail_logs','settings','chapter_unlocks'
  ] loop
    execute format('drop policy if exists %I_admin_all on public.%I', t, t);
    execute format(
      'create policy %I_admin_all on public.%I for all using (public.is_admin()) with check (public.is_admin())',
      t, t
    );
  end loop;
end $$;

-- ============================================================
-- Vá 16/12/2026: chặn tự nâng quyền qua profiles
-- Policy profiles_own cho người dùng sửa dòng của mình, nhưng 3 cột
-- role/balance_xu/locked chỉ admin hoặc server (service role,
-- auth.uid() null) mới sửa được. Xem fix-rls-2026-12-16.sql.
-- ============================================================
create or replace function public.protect_profile_sensitive_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null
     and auth.uid() = old.id
     and not public.is_admin()
     and (new.role is distinct from old.role
          or new.balance_xu is distinct from old.balance_xu
          or new.locked is distinct from old.locked) then
    raise exception 'Không được tự sửa role/balance_xu/locked của chính mình';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_sensitive on public.profiles;
create trigger trg_protect_profile_sensitive
  before update on public.profiles
  for each row
  execute function public.protect_profile_sensitive_columns();
