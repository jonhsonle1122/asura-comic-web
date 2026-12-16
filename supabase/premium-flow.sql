-- ============================================================
-- Flow Premium thật (16/12/2026): đăng nhập độc giả + ví xu +
-- mở khóa chương trừ xu + nạp xu VietQR admin duyệt tay.
-- Chạy 1 lần trong Supabase Dashboard > SQL Editor.
-- An toàn chạy lại nhiều lần.
--
-- - payments.amount_xu / chapter_unlocks.amount_xu: số xu của giao dịch
--   (amount_vnd giữ giá trị quy đổi để báo cáo doanh thu).
-- - chapter_unlocks đã có PK (user_id, chapter_id) chống mở trùng.
-- - settings mặc định: giá mở khóa 10 xu/chương, gói nạp đề xuất.
--   Ngân hàng nhận VietQR (bank_bin/bank_account/bank_holder) admin tự
--   nhập trong Admin > Doanh thu, không ghi sẵn ở đây.
-- - Policy đọc của chính mình cho profiles/payments/chapter_unlocks
--   đã có trong schema.sql; file này tạo lại cho chắc.
-- ============================================================

alter table public.payments
  add column if not exists amount_xu bigint not null default 0;
alter table public.chapter_unlocks
  add column if not exists amount_xu bigint not null default 0;

-- Chống mở khóa trùng (PK đã có từ schema gốc; thêm unique riêng nếu thiếu)
create unique index if not exists chapter_unlocks_user_chapter_uniq
  on public.chapter_unlocks (user_id, chapter_id);

insert into public.settings (key, value) values
  ('premium_chapter_price_xu', '10'::jsonb),
  ('topup_packages', '[
    {"amountVnd": 10000, "xu": 100},
    {"amountVnd": 20000, "xu": 220},
    {"amountVnd": 50000, "xu": 600},
    {"amountVnd": 100000, "xu": 1300}
  ]'::jsonb)
on conflict (key) do nothing;

-- settings: anon chỉ đọc key công khai (thêm giá xu + gói nạp);
-- bank_bin/bank_account/bank_holder và khóa AI chỉ server/admin đọc.
drop policy if exists settings_public_read on public.settings;
create policy settings_public_read on public.settings
  for select using (
    key in (
      'revenue_split', 'premium_chapter_price_vnd',
      'premium_chapter_price_xu', 'topup_packages'
    )
    or public.is_admin()
  );

-- Độc giả đọc dữ liệu của chính mình (ghi tiền/xu chỉ qua API server)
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
