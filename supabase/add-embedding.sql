-- ============================================================
-- Embedding AI cho tìm kiếm theo nghĩa + gợi ý truyện tương tự
-- Chạy 1 lần trong Supabase Dashboard > SQL Editor.
-- An toàn chạy lại nhiều lần.
--
-- embedding: vector gemini-embedding-001 (768 số) lưu jsonb mảng số,
-- không cần extension pgvector. Chỉ API server (service role) ghi;
-- client không đọc trực tiếp cột này (tìm kiếm/gợi ý qua /api/search,
-- /api/recommend). Sau khi chạy file này: gắn GEMINI_API_KEY trên
-- Vercel rồi vào Admin > Tool cào truyện bấm "Tạo embedding AI".
-- ============================================================

alter table public.comics
  add column if not exists embedding jsonb,
  add column if not exists embedding_updated_at timestamptz;
