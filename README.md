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
(`src/lib/seed.ts`: 12 truyện xuất bản + 3 truyện chờ duyệt); bookmark, lịch sử
đọc, bình luận, đánh giá sao lưu vào `localStorage` của trình duyệt.
Nhờ vậy `npm run build` và chạy thử luôn được ngay, không cần tài khoản gì.
Riêng khu admin: thao tác ghi luôn đi qua API server (xem mục dưới) nên khi
chưa cấu hình service role key, admin sẽ hiện cảnh báo và báo lỗi thật thay vì
báo thành công giả.

Khu quản trị: vào `/admin`, mật khẩu mặc định chạy thử là `admin123`
(lấy từ biến môi trường `ADMIN_PASSWORD` — **bắt buộc đổi khi vận hành thật**).

**Tài khoản demo admin chỉ xem** (tùy chọn): đặt thêm biến môi trường
`ADMIN_DEMO_PASSWORD` rồi redeploy — ai đăng nhập `/admin` bằng mật khẩu
này xem được toàn bộ khu quản trị (dashboard, tool cào, doanh thu, cài đặt
AI…) nhưng server chặn mọi thao tác ghi/sửa/xóa/gửi mail bằng lỗi 403
"Tài khoản demo chỉ xem, không sửa được dữ liệu"; thông tin ngân hàng và
email độc giả cũng được che, khóa AI chỉ hiện 4 ký tự cuối như thường.
Hợp để đăng kèm bài bán source code cho khách test admin. Để trống biến
này là tắt demo; đừng đặt trùng `ADMIN_PASSWORD`.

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
- Tool cào truyện thật từ **MangaDex API**: tìm truyện có bản dịch tiếng Việt,
  cào metadata + bìa thật + tối đa 50 chương/lần vào Supabase (xem mục dưới)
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
   từ Supabase (trang chủ ghi rõ nguồn dữ liệu); nếu Supabase trống hoặc lỗi,
   app giữ seed mẫu. Phần **ghi** xem mục "Ghi database qua API server" dưới đây.

> Lưu ý bảo mật: anon key chỉ an toàn khi RLS đã bật đúng như `schema.sql`.
> Không bao giờ đưa `service_role` key vào biến `NEXT_PUBLIC_*` hay commit lên git.

## Ghi database qua API server (hướng A, 16/12/2026)

Trước đây admin ghi bằng khóa anon nên RLS chặn mà giao diện vẫn báo thành
công (lỗi nuốt im lặng). Nay **mọi thao tác ghi đi qua API route phía server**
dùng `SUPABASE_SERVICE_ROLE_KEY` (bỏ qua RLS, chỉ tồn tại trên server):

- `GET /api/admin/data` — nạp dữ liệu khu admin (thấy đủ truyện
  pending/rejected/hidden, profiles, payments, mail_logs, crawl_jobs…).
- `POST /api/admin/mutate {action, payload}` — mọi thao tác admin
  (duyệt/từ chối/ẩn/hiện/thêm/sửa/xóa truyện, chương, tác giả, thể loại;
  đổi vai trò/khóa người dùng; thông báo; duyệt rút tiền; ghi log mail).
  Chỉ nhận action trong danh sách trắng, mỗi action chạm đúng bảng/cột định
  sẵn — client không gửi được tên bảng tùy ý.
- `GET/POST /api/comments`, `POST /api/comments/like` — bình luận khách
  (chưa đăng nhập) lưu thật, validate độ dài, trả lời 1 cấp.
- `POST /api/ratings` — chấm sao khách: bảng `ratings` có PK
  `(user_id, comic_id)` nên không ghi được dòng `user_id` null; thay vào đó
  cập nhật trực tiếp `comics.rating`/`rating_count` theo trung bình có trọng
  số. Giới hạn: chưa chặn được chấm nhiều lần từ nhiều máy khi chưa có đăng
  nhập; client giữ `myRatings` trong localStorage để tránh chấm lại cùng máy.
- `GET/POST /api/reactions` — reaction khách lưu vào bảng `reactions`
  (`user_id` null). Giới hạn demo: đổi emoji/tắt reaction không xóa được
  dòng cũ (không có danh tính để đối chiếu), số đếm có thể phình dần.

Cả hai route admin đều kiểm tra cookie đăng nhập admin trước khi ghi.
Giao diện **chờ kết quả API**: thành công mới cập nhật + toast, lỗi hiện
toast đỏ với thông điệp thật. Thiếu `SUPABASE_SERVICE_ROLE_KEY` thì API trả
lỗi 500 kèm hướng dẫn thêm biến (xem mục Tool cào truyện) và khu admin hiện
banner cảnh báo, giữ dữ liệu local để xem.

**Vá bảo mật RLS (bắt buộc chạy 1 lần trên database đang sống):** mở
Supabase Dashboard → SQL Editor, chạy toàn bộ
`supabase/fix-rls-2026-12-16.sql`. File này (1) thêm trigger chặn người dùng
tự sửa `profiles.role`/`balance_xu`/`locked` (tự nâng admin) và (2) thu hẹp
`settings` chỉ cho anon đọc key công khai. Chạy lại nhiều lần vẫn an toàn;
cài mới từ `schema.sql` đã gồm sẵn hai vá này.

## Tool cào truyện từ MangaDex

Trang `/admin/crawl`: nhập từ khóa → **Tìm trên MangaDex** (chỉ hiện truyện có
bản dịch tiếng Việt do cộng đồng đóng góp) → **Cào truyện này**. Server gọi
MangaDex API v5 (`https://api.mangadex.org`), lấy metadata, bìa thật, tác giả,
thể loại và danh sách chapter tiếng Việt, rồi ghi vào Supabase bằng
**service role key** (bỏ qua RLS). Lịch sử mỗi lần cào nằm ở bảng `crawl_jobs`.

**Bắt buộc thêm biến môi trường `SUPABASE_SERVICE_ROLE_KEY`:**

1. Supabase Dashboard → project của web → **Settings → API Keys** → copy khóa
   **`service_role`** (khóa bí mật, không phải anon/publishable).
2. Vercel → project → **Settings → Environment Variables** → thêm
   `SUPABASE_SERVICE_ROLE_KEY` = khóa vừa copy (Production/Preview/Development).
3. **Redeploy** để áp dụng. Chạy local thì thêm vào `.env.local`.

> ⚠️ Service role key bỏ qua toàn bộ RLS. Chỉ để phía server (API route đã kiểm
> tra cookie admin), tuyệt đối không đặt tên `NEXT_PUBLIC_*`, không commit lên git,
> không gửi cho ai. Lộ key thì vào Supabase reset ngay.

**Cách hoạt động / giới hạn:**

- Mỗi lần cào tối đa **50 chương đầu tiên** (chọn 10/20/30/50 ở trang admin) để
  tránh timeout Vercel; gọi MangaDex tuần tự, nghỉ ~250ms giữa các request.
- Bỏ qua chapter lẻ (10.5), chapter không có ảnh, chapter link ngoài; trùng số
  chương thì giữ bản dịch mới nhất. Cào lại cùng truyện: chương đã có được bỏ qua
  (chống trùng theo id), metadata/bìa được cập nhật.
- **URL ảnh MangaDex (at-home) hết hạn sau ~15 phút** nên DB chỉ lưu
  `chapters.source_url = 'mangadex:{chapterId}'`; trang đọc gọi
  `GET /api/chapter-pages?chapterId=...` để lấy URL ảnh tươi mỗi lần đọc
  (cache 5 phút). Bìa truyện thì lưu URL cố định `uploads.mangadex.org/covers/...`.
- Bản dịch trên MangaDex do cộng đồng đóng góp, chất lượng/tiến độ tùy nhóm dịch;
  truyện nổi tiếng chưa chắc có bản tiếng Việt đầy đủ. Chỉ cào nội dung có quyền
  sử dụng — vận hành công khai cần cân nhắc bản quyền.

## Deploy lên Vercel

1. Đẩy thư mục này lên một repo GitHub riêng.
2. Vào https://vercel.com → **Add New → Project** → import repo.
   Framework preset tự nhận **Next.js**, không cần sửa build command.
3. Ở bước cấu hình (hoặc Settings → Environment Variables), thêm:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (bắt buộc cho admin ghi + tool cào; xem trên)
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
    api/admin/data/          Nạp dữ liệu admin (service role)
    api/admin/mutate/        Mọi thao tác ghi admin (danh sách trắng action)
    api/admin/chapter-pages/ Trình sửa trang: list/upload/xóa, replace/,
                             reorder/, import-source/ (nhập từ MangaDex)
    api/chapter-pages/       Reader lấy ảnh: trang đã lưu ưu tiên, rồi MangaDex
    api/comments/ ratings/ reactions/   Bình luận, chấm sao, reaction khách
    api/search/ recommend/  Tìm kiếm thông minh + gợi ý truyện tương tự
    api/admin/embeddings/   Admin tạo embedding AI cho kho truyện
  components/                Header (Ctrl+K), Cover (bìa tự vẽ), ComicCard, admin-ui
  lib/
    types.ts  seed.ts        Kiểu dữ liệu + dữ liệu mẫu hư cấu
    store.tsx                State dùng chung, localStorage, đọc Supabase (anon)
    admin-api.ts             Client gọi API admin/công khai, ném lỗi thật
    db-map.ts                Map dòng Supabase → shape client
    supabase.ts              Client Supabase anon (đọc phía người dùng)
    supabase-admin.ts        Service role client + kiểm cookie admin (server)
    admin-auth.ts            Kiểm tra mật khẩu admin
  middleware.ts              Chặn /admin/* khi chưa đăng nhập
supabase/
  schema.sql                 Bảng + RLS (đã gồm vá 16/12/2026)
  seed.sql                   Dữ liệu mẫu
  fix-rls-2026-12-16.sql     Vá RLS chạy riêng trên database đang sống
  storage-chapter-pages.sql  Tạo bucket chapter-pages (chạy 1 lần trong SQL Editor)
  add-embedding.sql          Thêm cột embedding cho tìm kiếm AI (chạy 1 lần)
  premium-flow.sql           Cột/settings flow Premium ví xu (chạy 1 lần)
  add-profile.sql            Cột avatar_url cho trang hồ sơ độc giả (chạy 1 lần)
```

## Việc còn thiếu để vận hành thật

- Đăng nhập độc giả Supabase Auth + ví xu + mở khóa Premium trừ xu đã có
  (mục Flow Premium thật cuối file). Còn thiếu: admin chuyển sang kiểm tra
  `profiles.role='admin'` thay cho mật khẩu chung; chấm sao/reaction gắn
  `user_id` thật để chống chấm trùng; bookmark/lịch sử đọc lên database.
- Chống spam bình luận/reaction của khách (rate limit/captcha) trước khi mở
  công khai đông người dùng.
- Upload ảnh bìa vào Supabase Storage (`cover_url`).
- Nạp xu hiện VietQR duyệt tay; thanh toán tự động qua cổng/webhook ngân
  hàng (chống cộng trùng bằng `payments.gateway_ref`) và chốt tỉ lệ chia
  doanh thu (hiện ghi 70/30 là đề xuất) là đợt sau. Bucket ảnh Premium
  chuyển private + signed URL để khóa tuyệt đối tầng dữ liệu.
- Tool cào MangaDex đã có (thủ công, tối đa 50 chương đầu/lần); còn thiếu:
  cào tiếp các chương sau 50, chạy nền theo lịch (cron/queue) tự cập nhật chương mới.
- Gửi mail thật qua Resend/SMTP; chat cộng đồng realtime qua Supabase Realtime
  (bảng `chat_messages` đã có sẵn trong schema).

## Trình sửa trang trong chương (16/12/2026)

- Admin → Quản lý chương → nút **Trang** ở mỗi chương: lưới thumbnail các
  trang đã lưu tại web; tải thêm ảnh (jpg/png/webp/gif/avif, ≤10MB/ảnh,
  tối đa 100 ảnh/lần, nối tiếp cuối), thay ảnh từng trang, xóa trang
  (xác nhận hai bước trên giao diện), đổi vị trí bằng ← →.
- Ảnh lưu ở bucket Supabase Storage `chapter-pages` (public read; ghi/xóa
  chỉ qua API server + service role sau khi kiểm cookie admin), đường dẫn
  `{chapterId}/{thứ-tự}-{timestamp}-{random}.{ext}`; dòng trang ở bảng
  `chapter_pages`, `chapters.page_count` tự cập nhật theo số trang thật.
  **Cần chạy `supabase/storage-chapter-pages.sql` một lần** trong Supabase
  SQL Editor để tạo bucket trước khi upload/nhập trang.
- Chương cào MangaDex: bấm **Nhập trang từ nguồn về web để sửa** — server
  tải từng ảnh at-home (tối đa 120 trang) upload vào bucket, thay toàn bộ
  trang đã lưu cũ; lỗi trang nào báo rõ trang đó và không thay đổi gì.
- Reader ưu tiên trang đã lưu tại web; chương chưa có trang lưu giữ nguyên
  hành vi cũ (MangaDex at-home / panel mẫu). Khóa Premium hiện là demo phía
  giao diện: reader chỉ gọi API lấy ảnh khi chương không bị khóa; URL ảnh
  trong bucket public nên chưa phải khóa thật ở tầng dữ liệu.
- Giới hạn: chưa kéo-thả sắp xếp (dùng ← →), chưa sửa ảnh hàng loạt,
  nhập nguồn chưa có thanh tiến trình từng trang.

## AI gợi ý truyện + tìm kiếm thông minh (16/12/2026)

- **Tìm kiếm** (Ctrl+K + trang Duyệt truyện, ô tìm + gợi ý câu mẫu):
  luôn chạy điểm từ khóa bỏ dấu — gõ "tu tien" ra truyện tu tiên/võ hiệp,
  khớp tiêu đề nặng nhất rồi thể loại/tác giả/mô tả, có từ đồng nghĩa
  ("bảo thù" ≈ "trả thù", "trọng sinh" ≈ "trùng sinh"). Có embedding AI
  thì trộn thêm điểm ngữ nghĩa, kết quả AI đóng góp đáng kể mang nhãn
  **AI** màu hồng.
- **Gợi ý**: trang truyện có mục "Có thể bạn cũng thích" (server tính:
  cosine embedding nếu có, không thì thể loại chung + rating + lượt đọc);
  trang chủ có "Gợi ý cho bạn" theo thể loại của truyện đã đọc/bookmark
  trên máy (localStorage, không cần đăng nhập), chưa có lịch sử thì hiện
  truyện rating cao.
- **Bật phần AI hiểu nghĩa** (3 bước, thiếu bước nào web vẫn chạy theo
  từ khóa, không lỗi):
  1. Chạy `supabase/add-embedding.sql` một lần trong Supabase SQL Editor
     (thêm cột `comics.embedding` jsonb + `embedding_updated_at`).
  2. Lấy khóa Gemini miễn phí tại https://aistudio.google.com/apikey,
     dán vào **Admin → Cài đặt AI** rồi bấm Lưu khóa (tự test khóa thật
     trước khi lưu, đổi khóa có hiệu lực ngay, không cần deploy lại).
     Khóa lưu ở `settings.gemini_api_key` trong database — policy
     `settings_public_read` chỉ cho anon đọc 2 key công khai
     (`revenue_split`, `premium_chapter_price_vnd`) nên khóa này anon
     không đọc được; chỉ API server (service role) đọc/ghi, admin chỉ
     thấy 4 ký tự cuối. Biến môi trường `GEMINI_API_KEY` trên Vercel
     vẫn dùng được làm dự phòng khi database chưa có khóa.
  3. Admin → Tool cào truyện → **Tạo embedding AI cho kho truyện**
     (nhúng tiêu đề + thể loại + tác giả + mô tả bằng
     `gemini-embedding-001`, 768 chiều, tối đa 100 truyện/lần; truyện
     mới cào/sửa xong bấm lại, truyện đã mới nhất tự bỏ qua; nút "Tạo
     lại toàn bộ" nhúng lại hết khi đổi model).
- Giới hạn: câu tìm tối đa 200 ký tự; embedding lưu jsonb và so cosine
  phía server (kho vài nghìn truyện vẫn ổn, lớn hơn nên chuyển pgvector);
  chưa có khóa thì nhãn AI không xuất hiện và gợi ý đi theo thể loại.

## OpenRouter — một khóa gọi nhiều model (16/12/2026)

- **Admin → Cài đặt AI → thẻ OpenRouter**: dán khóa lấy tại
  https://openrouter.ai/keys, lưu sẽ tự test thật với OpenRouter trước
  (khóa sai không lưu), khóa lưu ở `settings.openrouter_api_key` —
  policy `settings_public_read` không cho anon đọc, chỉ API server
  (service role) đọc/ghi, admin chỉ thấy 4 ký tự cuối. Biến môi trường
  `OPENROUTER_API_KEY` trên Vercel là dự phòng khi database chưa có khóa.
- **Chọn model**: danh sách tải thật từ OpenRouter
  (`GET /api/v1/models`, cache server ~1 giờ, không cần khóa để xem),
  tìm theo tên/id, lọc "Chỉ model miễn phí", hiện giá mỗi 1M token +
  context length. Model đã chọn lưu ở `settings.openrouter_model`;
  chưa chọn thì mặc định động là model `:free` đầu tiên (ưu tiên
  `google/gemma...:free`) trong danh sách tải về.
- **Thử model**: gửi một câu chào ngắn bằng khóa + model đã chọn, hiện
  câu trả lời và thời gian phản hồi.
- Gói free: model `:free` giới hạn 50 lượt/ngày, 20 lượt/phút; nạp từ
  10 đô credit lên 1.000 lượt/ngày. Phần embedding tìm kiếm vẫn dùng
  Gemini (miễn phí hào phóng hơn); OpenRouter dành cho tính năng AI chữ
  sau này (tóm tắt, gắn thẻ...) qua `chatCompletion()` trong
  `src/lib/openrouter.ts`.

## AI tóm tắt truyện (16/12/2026)

- **Admin → Quản lý truyện → nút "🤖 AI tóm tắt"** ở mỗi truyện (trang
  cào truyện cũng có nút "AI tóm tắt truyện vừa cào" sau khi cào xong):
  mở panel là AI viết nháp ngay bằng OpenRouter (khóa + model đã chọn ở
  Cài đặt AI) — tóm tắt tiếng Việt 120–200 chữ không spoil kết, kèm
  câu hook ≤20 chữ và 3–6 thể loại/từ khóa gợi ý dạng chip (chỉ tham
  khảo, không tự gắn thể loại).
- `POST /api/admin/ai-summary {comicId}` chỉ trả bản nháp, **không ghi
  database**. Admin sửa nháp trong textarea rồi bấm "Lưu tóm tắt này"
  mới ghi vào `comics.synopsis` qua mutate `comic.update`; "Viết lại"
  gọi AI lần nữa (mỗi lần tốn 1 lượt OpenRouter — gói free 50 lượt/ngày
  với model `:free`, hết lượt báo lỗi 429 rõ ràng; chưa dán khóa thì
  nhắc vào Admin → Cài đặt AI).
- Lưu xong panel hiện nút **"Tạo lại embedding cho kho truyện"**
  (`POST /api/admin/embeddings`): nên bấm vì embedding cũ dựa trên mô
  tả cũ, tạo lại để tìm kiếm theo nghĩa + gợi ý cập nhật tóm tắt mới.

## Chatbot gợi ý truyện cho độc giả (16/12/2026)

- **Nút nổi "🤖 Gợi ý truyện"** góc dưới-phải trên mọi trang người dùng
  (ẩn trong `/admin`): khung chat tông tím tối, câu hỏi mẫu bấm là gửi,
  thẻ truyện (bìa, tên, rating) bấm sang trang truyện, hội thoại giữ
  trong `sessionStorage` nên chuyển trang không mất.
- `POST /api/chatbot {messages}` (tối đa 12 tin gần nhất, mỗi tin
  ≤500 ký tự; giới hạn 10 tin/phút/IP): truy hồi tối đa 8 truyện ứng
  viên từ kho thật (published) bằng search-core + embedding Gemini
  nếu có khóa — danh sách này là nguồn sự thật duy nhất, prompt cấm
  bịa truyện ngoài danh sách; model kèm mã `[comic:slug]` để server
  bóc ra thành thẻ truyện, text hiển thị không còn mã thô.
- Thứ tự sinh câu trả lời: **Gemini chat** (`gemini-3.5-flash-lite`,
  dùng chung khóa Gemini ở Admin → Cài đặt AI, gói free hào phóng) →
  **OpenRouter** model admin đã chọn (gói free 50 lượt/ngày với model
  `:free`) → **dự phòng cố định** liệt kê truyện khớp nhất. Thiếu
  khóa/hết lượt cả hai vẫn trả lời được, không lỗi giao diện.

## Flow Premium thật: đăng nhập + ví xu + mở khóa trừ xu (16/12/2026)

- **Đăng nhập độc giả** Supabase Auth: `/login`, `/register` (email + mật
  khẩu, nút Google sẵn sàng phía client). Header hiện tên + số dư xu +
  đăng xuất khi đã đăng nhập. Lần đầu đăng nhập, `POST /api/me/bootstrap`
  tạo dòng `profiles` phía server (role `reader`, 0 xu) — client không
  tự ghi role/balance (trigger RLS cũng chặn). `GET /api/me` trả hồ sơ +
  chương đã mở khóa.
- **Ví xu** `/wallet`: số dư, lịch sử giao dịch của mình, gói nạp đề xuất
  10.000đ=100 xu / 20.000đ=220 / 50.000đ=600 / 100.000đ=1.300 (admin sửa
  trong settings `topup_packages`). Chọn gói → `POST /api/wallet` tạo yêu
  cầu nạp (`payments` topup pending, mã nội dung chuyển khoản duy nhất
  `NAPXU-{mã ngắn}` ở `gateway_ref`) → hiện **VietQR**
  (`img.vietqr.io`) theo ngân hàng admin cấu hình.
- **Cấu hình Premium** ở Admin → Doanh thu: giá mở khóa 1 chương (mặc
  định **10 xu**, settings `premium_chapter_price_xu`) + mã BIN / số tài
  khoản / chủ tài khoản nhận VietQR (settings `bank_bin`, `bank_account`,
  `bank_holder` — để trống sẵn, admin tự nhập, không ghi tài khoản thật
  vào code). Chưa nhập ngân hàng thì ví xu báo rõ chưa hiện mã QR được.
- **Duyệt nạp tay**: Admin → Doanh thu → "Yêu cầu nạp xu chờ duyệt" đối
  chiếu sao kê theo nội dung `NAPXU-…`, bấm Duyệt (xác nhận hai bước) →
  cộng xu đúng một lần (chống duyệt hai lần bằng update có điều kiện
  `status='pending'`), hoặc Từ chối.
- **Mở khóa trừ xu** `POST /api/unlock {chapterId}` (Bearer token): đã mở
  thì không trừ lại; kiểm số dư, trừ xu bằng update có điều kiện chống
  đua, ghi `chapter_unlocks` (PK user+chapter; lỗi thì hoàn xu),
  `payments` unlock + `revenues` chia tác giả theo `revenue_split`
  (70/30 đề xuất, quy đổi 1 xu ≈ 100đ). Thiếu xu → 402 kèm số dư/giá,
  reader dẫn sang `/wallet`; chưa đăng nhập → 401 dẫn đăng nhập. Reader
  bỏ hẳn mở khóa demo localStorage: chương Premium hiện giá xu + số dư,
  mở xong đọc ngay, đã mở đọc được trên mọi máy.
- **Khóa ảnh Premium tầng dữ liệu**: `GET /api/chapter-pages` với chương
  Premium bắt buộc cookie admin hoặc Bearer token của độc giả đã mở khóa
  mới trả ảnh (cả trang đã lưu lẫn MangaDex at-home), chưa mở → 403
  không trả URL. **Giới hạn còn lại:** bucket `chapter-pages` vẫn public
  nên ai có URL trực tiếp của trang đã lưu vẫn xem được; khóa tuyệt đối
  cần bucket private + signed URL (đợt sau).
- **Cần làm một lần khi triển khai:**
  1. Chạy `supabase/premium-flow.sql` trong Supabase SQL Editor (cột
     `amount_xu`, settings mặc định giá xu/gói nạp, policy đọc của chính
     mình; chạy lại an toàn).
  2. Supabase Dashboard → Authentication: bật Email provider (cân nhắc tắt
     "Confirm email" nếu muốn đăng ký xong dùng ngay; bật thì độc giả phải
     bấm link xác nhận trong email). Muốn đăng nhập Google: bật Google
     provider, điền Client ID/Secret từ Google Cloud, thêm Redirect URL
     `https://asura-comic-web.vercel.app/**` (và Site URL cùng domain)
     trong Authentication → URL Configuration.
  3. Admin → Doanh thu nhập ngân hàng nhận VietQR + kiểm tra giá xu.

## Trang hồ sơ độc giả `/profile` (16/12/2026)

- Chưa đăng nhập vào `/profile` hiện màn dẫn đăng nhập. Đã đăng nhập:
  xem/sửa **tên hiển thị** (≤50 ký tự), email chỉ xem, vai trò, số dư xu
  + nút sang `/wallet`.
- **Ảnh đại diện**: upload jpg/png/webp ≤2MB lên bucket `chapter-pages`
  thư mục `avatars/{userId}/...` qua `POST /api/me/avatar` (service role,
  xóa file cũ), hoặc dán URL `https://...` qua `PATCH /api/me/profile`;
  `DELETE /api/me/avatar` xóa về chữ cái đầu mặc định. Header hiện avatar
  (thay chữ cái đầu), bấm tên/avatar mở menu Hồ sơ / Ví xu / Đăng xuất.
- **Đổi mật khẩu** ngay trong trang (Supabase Auth `updateUser` phía
  client, nhập mới + xác nhận).
- Mục **Chương đã mở khóa** lấy từ `chapter_unlocks` kèm tên truyện/chương
  bấm vào đọc; mục **Truyện đang đọc / Bookmark** lấy từ localStorage của
  máy hiện tại (chưa đồng bộ tài khoản, trang ghi rõ); **giao dịch xu gần
  đây** rút gọn + link `/wallet` xem đầy đủ.
- API: `GET/PATCH /api/me/profile`, `POST/DELETE /api/me/avatar` đều xác
  thực Bearer <redacted>; PATCH chỉ nhận `displayName`/`avatarUrl`,
  gửi kèm `role`/`balanceXu`/`locked`/`email` là 400 (trigger DB cũng chặn
  tự sửa cột nhạy cảm).
- **Cần chạy một lần:** `supabase/add-profile.sql` trong Supabase SQL
  Editor để thêm cột `profiles.avatar_url` (`display_name` đã có từ
  schema gốc; `schema.sql` đã cập nhật tương ứng cho cài mới). Chưa chạy
  thì sửa tên vẫn được, lưu avatar báo lỗi kèm nhắc chạy file này.
