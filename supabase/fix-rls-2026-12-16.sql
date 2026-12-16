-- ============================================================
-- Vá lỗ hổng RLS — chạy 1 lần trên database đang sống
-- (Supabase Dashboard > SQL Editor). An toàn chạy lại nhiều lần.
--
-- 1. Chặn người dùng tự sửa profiles.role / balance_xu / locked
--    (trước đây policy profiles_own cho toàn quyền trên dòng của mình,
--    mở đăng ký tài khoản là ai cũng tự nâng thành admin được).
-- 2. Thu hẹp settings_public_read: anon chỉ đọc được key công khai,
--    key còn lại chỉ admin.
-- ============================================================

-- ---------- 1. Trigger bảo vệ cột nhạy cảm của profiles ----------
create or replace function public.protect_profile_sensitive_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Service role / SQL Editor: auth.uid() null → cho qua (server ghi hộ admin).
  -- Admin thật (profiles.role='admin'): cho qua.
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

-- ---------- 2. settings: chỉ key công khai mới đọc anon ----------
drop policy if exists settings_public_read on public.settings;
create policy settings_public_read on public.settings
  for select using (
    key in ('revenue_split', 'premium_chapter_price_vnd')
    or public.is_admin()
  );
