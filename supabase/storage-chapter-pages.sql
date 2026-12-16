-- ============================================================
-- Bucket lưu ảnh trang chương (trình sửa trang trong chương)
-- Chạy 1 lần trong Supabase Dashboard > SQL Editor.
-- An toàn chạy lại nhiều lần.
--
-- Bucket public: ai có URL cũng đọc được ảnh (reader hiển thị trực tiếp).
-- Ghi/xóa chỉ qua API server bằng service role (bỏ qua RLS storage)
-- sau khi kiểm tra cookie admin — không cần policy ghi.
-- ============================================================

insert into storage.buckets (id, name, public)
values ('chapter-pages', 'chapter-pages', true)
on conflict (id) do update set public = true;

drop policy if exists chapter_pages_bucket_public_read on storage.objects;
create policy chapter_pages_bucket_public_read on storage.objects
  for select using (bucket_id = 'chapter-pages');
