-- ============================================================
-- Trang hồ sơ độc giả (/profile) — chạy 1 lần trong
-- Supabase Dashboard > SQL Editor. An toàn chạy lại nhiều lần.
--
-- profiles.display_name đã có từ schema gốc; file này thêm
-- avatar_url (URL ảnh đại diện: file trong bucket chapter-pages
-- thư mục avatars/{userId}/... hoặc URL ngoài độc giả dán).
-- Chỉ API server (service role) ghi cột này sau khi xác thực
-- access token; trigger protect_profile_sensitive_columns vẫn
-- chặn tự sửa role/balance_xu/locked như cũ.
-- ============================================================

alter table public.profiles
  add column if not exists avatar_url text;
