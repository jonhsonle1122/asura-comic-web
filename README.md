# Asura Comic Web — Next.js + Supabase

Web truyện tranh dựng theo bản phác thảo đặc tả (khung tính năng source Sharecode 38292),
triển khai bằng **Next.js (App Router, TypeScript, Tailwind CSS)** + **Supabase**, sẵn sàng deploy **Vercel**.

Giao diện nền tối tím theo bản demo clone Asura Scans đã duyệt. Toàn bộ truyện/bìa là
**dữ liệu mẫu hư cấu tự tạo** — không dùng nội dung hay bìa của bất kỳ trang nào.

## Chạy local ngay (không cần Supabase)

```bash
npm install
npm run dev
# mở http://localhost:3000
```

**Cơ chế fallback:** khi chưa có biến môi trường `NEXT_PUBLIC_SUPABASE_URL` /
`NEXT_PUBLIC_SUPABASE_ANON_KEY`, app tự dùng dữ liệu seed trong code
(`src/lib/seed.ts`: 12 truyện xuất bản + 3 truyện chờ duyệt) và lưu thao tác
(bookmark, lịch sử đọc, bình luận, CRUD admin…) vào `localStorage` của trình duyệt.
Nhờ vậy `npm run build` và chạy thử luôn được ngay, không cần tài khoản gì.

Khu quản trị: vào `/admin`, mật khẩu mặc định chạy thử là `admin123`
(lấy từ biến môi trường `ADMIN_PASSWORD` — **bắt buộc đổi khi vận hành thật**).

## Tính năng đã dựng

**Phía người dùng**

- Trang chủ: hero + dải bìa, Đọc tiếp (lịch sử đọc), Trending Today,
  Latest Updates, sidebar Popular (Tuần/Tháng/Toàn thời gian), thông báo mới
- Tìm kiếm Ctrl+K (modal lọc trực tiếp), menu Thể loại kèm số truyện
- `/comics` danh sách toàn bộ truyện; `/browse` duyệt lọc thể loại/trạng thái/sắp xếp
- `/comic/[slug]` chi tiết: bìa, tác giả, thể loại, tóm tắt, đánh giá sao bấm chọn,
  bookmark, danh sách chương (tìm/sắp xếp, dấu ✓ đã đọc, nhãn PREMIUM)
- `/read/[slug]/[chapter]` trang đọc cuộn dọc toàn màn hình: chạm ẩn/hiện điều khiển,
  cài đặt độ rộng ảnh + khoảng cách panel, chương Premium có màn mở khóa,
  cuối chương "You're all caught up!", reaction 5 emoji + bình luận
  (đăng, thích, trả lời một cấp, sắp xếp Nổi bật/Mới nhất)
- `/bookmarks`, `/announcements`

**Khu admin** (`/admin`, bảo vệ bằng `ADMIN_PASSWORD` + cookie session)

- Dashboard: thống kê, biểu đồ lượt đọc 7 ngày, truyện chờ duyệt
- Duyệt truyện: duyệt truyện người dùng đăng → hiện ngay ở trang chủ; từ chối
- Quản lý truyện: thêm/sửa/ẩn/hiện/xóa; Quản lý chương: thêm chương (kể cả khóa
  Premium), khóa/mở, xóa — chương mới đọc được ngay phía người dùng
- Quản lý tác giả, thể loại (CRUD; thể loại mới hiện ngay ở menu + bộ lọc)
- Quản lý người dùng: đổi vai trò độc giả/tác giả/admin, khóa/mở khóa
- Tool cào truyện mô phỏng: chọn nguồn + truyện đích, chạy log từng dòng,
  thêm thật 2 chương mới (chống trùng theo số chương)
- Gửi mail mô phỏng: chọn nhóm nhận, log gửi, lịch sử mail
- Doanh thu/thanh toán: tổng mở khóa, chia 70/30 (**đề xuất**, cần chốt),
  duyệt/từ chối yêu cầu rút tiền, bảng giao dịch

## Nối Supabase thật

1. Tạo project mới tại https://supabase.com (đừng dùng chung project của web khác).
2. Vào **SQL Editor**, chạy lần lượt:
   - `supabase/schema.sql` — toàn bộ bảng (profiles/roles, authors, categories,
     comics, chapters, chapter_pages, comments, reactions, bookmarks,
     reading_history, ratings, chapter_unlocks, payments, revenues,
     chat_messages, crawl_sources, crawl_jobs, mail_logs, settings,
     announcements) + Row Level Security (đọc công khai truyện/chương đã duyệt,
     ghi giới hạn theo người dùng, admin toàn quyền qua `profiles.role='admin'`).
   - `supabase/seed.sql` — 12 truyện mẫu + 207 chương + thể loại/tác giả/thông báo.
3. Lấy **Project URL** và **anon public key** ở Settings → API, tạo file `.env.local`:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-public-key>
   ADMIN_PASSWORD=<mat-khau-manh-cua-ban>
   ```

4. Chạy lại `npm run dev`. Khi có env, app đọc comics/chapters/categories/authors
   từ Supabase (trang chủ ghi rõ nguồn dữ liệu) và ghi best-effort các thao tác
   admin/bình luận/đánh giá lên Supabase; nếu Supabase trống hoặc lỗi, app giữ seed mẫu.

> Lưu ý bảo mật: anon key chỉ an toàn khi RLS đã bật đúng như `schema.sql`.
> Không bao giờ đưa `service_role` key vào biến `NEXT_PUBLIC_*` hay commit lên git.

## Deploy lên Vercel

1. Đẩy thư mục này lên một repo GitHub riêng.
2. Vào https://vercel.com → **Add New → Project** → import repo.
   Framework preset tự nhận **Next.js**, không cần sửa build command.
3. Ở bước cấu hình (hoặc Settings → Environment Variables), thêm:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `ADMIN_PASSWORD` (**đổi khỏi mặc định `admin123`**)
4. Bấm **Deploy**. Chưa set Supabase env thì bản deploy vẫn chạy bằng dữ liệu seed mẫu.
5. Sau khi đổi env, vào Deployments → **Redeploy** để áp dụng.

## Cấu trúc thư mục

```
src/
  app/
    page.tsx                 Trang chủ
    comics/ browse/          Danh sách + duyệt lọc
    comic/[slug]/            Chi tiết truyện
    read/[slug]/[chapter]/   Trang đọc + reaction/bình luận
    bookmarks/ announcements/
    admin/                   Dashboard, pending, comics, chapters, authors,
                             categories, users, crawl, mail, revenue, login
    api/admin/login/         API đăng nhập admin (cookie session)
  components/                Header (Ctrl+K), Cover (bìa tự vẽ), ComicCard, admin-ui
  lib/
    types.ts  seed.ts        Kiểu dữ liệu + dữ liệu mẫu hư cấu
    store.tsx                State dùng chung, localStorage, đọc/ghi Supabase
    supabase.ts              Client Supabase (tùy chọn, có fallback)
    admin-auth.ts            Kiểm tra mật khẩu admin
  middleware.ts              Chặn /admin/* khi chưa đăng nhập
supabase/
  schema.sql                 Bảng + RLS
  seed.sql                   Dữ liệu mẫu
```

## Việc còn thiếu để vận hành thật

- Đăng nhập người dùng thật (Supabase Auth email/Google) thay cho trạng thái local;
  admin chuyển sang kiểm tra `profiles.role='admin'` thay cho mật khẩu chung.
- Upload ảnh bìa/trang chương vào Supabase Storage (`cover_url`, `chapter_pages.image_url`).
- Thanh toán thật qua cổng có webhook (chống cộng trùng bằng `payments.gateway_ref`),
  chốt tỉ lệ chia doanh thu (hiện ghi 70/30 là đề xuất).
- Tool cào thật chạy nền theo lịch (cron/queue) + duyệt chương cào về;
  chỉ cào nội dung có quyền sử dụng.
- Gửi mail thật qua Resend/SMTP; chat cộng đồng realtime qua Supabase Realtime
  (bảng `chat_messages` đã có sẵn trong schema).
