import type {
  Announcement,
  AppUser,
  Author,
  Category,
  Chapter,
  Comic,
  CommentItem,
  Transaction,
} from "./types";

/** Dữ liệu mẫu hư cấu 100% — không lấy truyện/bìa của bất kỳ trang nào. */

export const seedCategories: Category[] = [
  { id: "cat-action", name: "Hành động", slug: "hanh-dong" },
  { id: "cat-fantasy", name: "Huyền huyễn", slug: "huyen-huyen" },
  { id: "cat-martial", name: "Võ hiệp", slug: "vo-hiep" },
  { id: "cat-romance", name: "Ngôn tình", slug: "ngon-tinh" },
  { id: "cat-regression", name: "Trùng sinh", slug: "trung-sinh" },
  { id: "cat-system", name: "Hệ thống", slug: "he-thong" },
  { id: "cat-comedy", name: "Hài hước", slug: "hai-huoc" },
  { id: "cat-drama", name: "Chính kịch", slug: "chinh-kich" },
];

export const seedAuthors: Author[] = [
  { id: "au-1", name: "Lâm Phong", bio: "Tác giả truyện võ hiệp" },
  { id: "au-2", name: "Tô Nguyệt", bio: "Tác giả ngôn tình" },
  { id: "au-3", name: "Hàn Vũ", bio: "Tác giả huyền huyễn" },
  { id: "au-4", name: "Diệp Thanh", bio: "Tác giả trùng sinh" },
  { id: "au-5", name: "Cố Trường An", bio: "Tác giả hệ thống" },
  { id: "au-6", name: "Mộ Dung Tuyết", bio: "Tác giả chính kịch" },
];

const C = (
  id: string,
  slug: string,
  title: string,
  authorId: string,
  categoryIds: string[],
  synopsis: string,
  status: Comic["status"],
  rating: number,
  ratingCount: number,
  views: number,
  hue: number,
  updatedAt: string,
  submittedBy?: string,
): Comic => ({
  id, slug, title, authorId, categoryIds, synopsis, status, rating,
  ratingCount, views, hue, updatedAt, submittedBy,
});

export const seedComics: Comic[] = [
  C("cm-1", "kiem-thanh-trong-sinh", "Kiếm Thánh Trọng Sinh", "au-1", ["cat-martial", "cat-regression"],
    "Kiếm thánh đời trước ngã xuống dưới kiếm của chính đồ đệ. Tỉnh lại ở tuổi mười sáu, chàng thề viết lại số mệnh bằng thanh kiếm gãy năm xưa.",
    "ongoing", 9.7, 9492, 1284000, 262, "2026-12-14"),
  C("cm-2", "phap-su-thap-cap", "Pháp Sư Tháp Cấp", "au-3", ["cat-fantasy", "cat-action"],
    "Thiếu niên không có ma lực bị đuổi khỏi học viện, vô tình nhặt được tháp pháp sư cổ đại thu nhỏ trong lòng bàn tay.",
    "ongoing", 9.4, 7210, 986000, 210, "2026-12-14"),
  C("cm-3", "tong-tai-lanh-lung", "Tổng Tài Lạnh Lùng Và Cô Vợ Nhỏ", "au-2", ["cat-romance", "cat-drama"],
    "Hợp đồng hôn nhân một năm với vị tổng tài nổi tiếng lạnh lùng — ai ngờ người rung động trước lại là anh.",
    "ongoing", 8.9, 5120, 754000, 330, "2026-12-13"),
  C("cm-4", "he-thong-dang-cap", "Hệ Thống Đẳng Cấp Vô Hạn", "au-5", ["cat-system", "cat-action"],
    "Mỗi lần bị đánh bại, hệ thống lại cộng thêm một cấp. Càng thua càng mạnh, chàng trai yếu nhất thành phố bắt đầu con đường nghịch thiên.",
    "ongoing", 9.2, 6880, 891000, 150, "2026-12-14"),
  C("cm-5", "vo-lam-chi-ton", "Võ Lâm Chí Tôn", "au-1", ["cat-martial", "cat-action"],
    "Mười năm ẩn cư trên núi, ngày xuống núi giang hồ đã đổi chủ. Một chưởng định lại trật tự võ lâm.",
    "completed", 9.5, 8340, 1102000, 20, "2026-11-30"),
  C("cm-6", "nu-hoang-tro-lai", "Nữ Hoàng Trở Lại", "au-4", ["cat-regression", "cat-drama"],
    "Bị hãm hại trong cung cấm, nàng trọng sinh về năm mười lăm tuổi, từng bước đòi lại ngôi vị và công bằng.",
    "ongoing", 9.1, 4960, 623000, 285, "2026-12-12"),
  C("cm-7", "tho-san-quai-vat", "Thợ Săn Quái Vật Cấp F", "au-3", ["cat-action", "cat-fantasy"],
    "Thợ săn hạng thấp nhất bị cả đội bỏ rơi trong hầm ngục, sống sót trở về với khả năng nhìn thấy điểm yếu của mọi quái vật.",
    "ongoing", 9.3, 6030, 845000, 95, "2026-12-14"),
  C("cm-8", "tiem-banh-nho", "Tiệm Bánh Nhỏ Bên Sông", "au-2", ["cat-romance", "cat-comedy"],
    "Chàng đầu bếp sao Michelin bỏ phố về quê mở tiệm bánh, va phải cô chủ quán cà phê đối diện khó tính nhất xóm.",
    "completed", 8.7, 3210, 402000, 40, "2026-11-18"),
  C("cm-9", "dai-ma-vuong", "Đại Ma Vương Học Làm Người Tốt", "au-5", ["cat-comedy", "cat-fantasy"],
    "Ma vương bị phong ấn nghìn năm tỉnh dậy, bị ép đi học lớp đạo đức của loài người để được tự do.",
    "ongoing", 9.0, 4470, 598000, 130, "2026-12-11"),
  C("cm-10", "thanh-xuan-nam-ay", "Thanh Xuân Năm Ấy", "au-6", ["cat-drama", "cat-romance"],
    "Mười năm sau ngày tốt nghiệp, nhóm bạn cũ gặp lại nhau ở quán trà đá cổng trường — nơi mọi chuyện bắt đầu.",
    "completed", 8.8, 2890, 356000, 190, "2026-10-25"),
  C("cm-11", "linh-khi-khoi-phuc", "Linh Khí Khôi Phục: Ta Có Thể Nhìn Thấy Thuộc Tính", "au-3", ["cat-system", "cat-fantasy"],
    "Linh khí toàn cầu khôi phục, sinh viên nghèo phát hiện mình nhìn thấy bảng thuộc tính của mọi vật.",
    "ongoing", 8.6, 3980, 512000, 170, "2026-12-13"),
  C("cm-12", "sat-thu-vo-danh", "Sát Thủ Vô Danh", "au-6", ["cat-action", "cat-drama"],
    "Sát thủ số một rửa tay gác kiếm, mở quán mì nhỏ. Nhưng quá khứ không dễ buông tha ai.",
    "ongoing", 9.6, 7720, 1045000, 0, "2026-12-14"),
  // Truyện chờ duyệt (hàng chờ admin)
  C("cm-p1", "long-than-dai-luc", "Long Thần Đại Lục", "au-3", ["cat-fantasy"],
    "Thiếu niên mang huyết mạch long thần thức tỉnh giữa đại lục đang chìm trong chiến tranh.",
    "pending", 0, 0, 0, 200, "2026-12-14", "tacgia_moi_01"),
  C("cm-p2", "co-vo-the-than", "Cô Vợ Thế Thân Của Bác Sĩ", "au-2", ["cat-romance"],
    "Thế thân cho chị gái trong cuộc hôn nhân sắp đặt, cô gái nhỏ dần chiếm trọn trái tim vị bác sĩ lạnh lùng.",
    "pending", 0, 0, 0, 315, "2026-12-13", "nguyet_anh"),
  C("cm-p3", "tu-tien-tu-con-so-0", "Tu Tiên Từ Con Số 0", "au-4", ["cat-martial", "cat-system"],
    "Không linh căn, không bối cảnh, chỉ có một cuốn sổ tay ghi chép mọi lần thất bại.",
    "pending", 0, 0, 0, 120, "2026-12-12", "docgia_thanh_tacgia"),
];

function makeChapters(): Chapter[] {
  const chapters: Chapter[] = [];
  const counts: Record<string, number> = {
    "cm-1": 24, "cm-2": 18, "cm-3": 15, "cm-4": 20, "cm-5": 30, "cm-6": 12,
    "cm-7": 16, "cm-8": 10, "cm-9": 9, "cm-10": 8, "cm-11": 14, "cm-12": 22,
    "cm-p1": 3, "cm-p2": 2, "cm-p3": 4,
  };
  for (const comic of seedComics) {
    const n = counts[comic.id] ?? 5;
    for (let i = 1; i <= n; i++) {
      chapters.push({
        id: `${comic.id}-ch-${i}`,
        comicId: comic.id,
        number: i,
        title: `Chương ${i}`,
        // 2 chương mới nhất của truyện đang ra là Premium (giống bản demo)
        isPremium: comic.status === "ongoing" && i > n - 2,
        views: Math.round(comic.views / Math.max(n, 1) / (1 + (n - i) * 0.05)),
        createdAt: new Date(Date.UTC(2026, 11, 14) - (n - i) * 86400000 * 2)
          .toISOString().slice(0, 10),
        pageCount: 7,
      });
    }
  }
  return chapters;
}

export const seedChapters: Chapter[] = makeChapters();

export const seedUsers: AppUser[] = [
  { id: "u-1", name: "Admin", email: "admin@example.com", role: "admin", locked: false, balance: 0 },
  { id: "u-2", name: "tacgia_moi_01", email: "tacgia01@example.com", role: "author", locked: false, balance: 1250 },
  { id: "u-3", name: "nguyet_anh", email: "nguyetanh@example.com", role: "author", locked: false, balance: 860 },
  { id: "u-4", name: "docgia_ha", email: "ha@example.com", role: "reader", locked: false, balance: 300 },
  { id: "u-5", name: "minh_khoi", email: "khoi@example.com", role: "reader", locked: false, balance: 50 },
  { id: "u-6", name: "spam_bot_99", email: "spam@example.com", role: "reader", locked: true, balance: 0 },
];

export const seedAnnouncements: Announcement[] = [
  { id: "an-1", title: "Ra mắt giao diện mới nền tối tím", body: "Trang chủ, trang đọc và khu quản trị đã được làm lại. Trải nghiệm đọc cuộn dọc mượt hơn, tìm kiếm nhanh bằng Ctrl+K.", createdAt: "2026-12-14" },
  { id: "an-2", title: "Mở đăng truyện cho tác giả", body: "Người dùng có thể tự đăng truyện; truyện sẽ qua hàng chờ duyệt của admin trước khi hiển thị công khai.", createdAt: "2026-12-12" },
  { id: "an-3", title: "Chương Premium và chia doanh thu", body: "Hai chương mới nhất của truyện đang ra có thể khóa Premium. Doanh thu mở khóa chia cho người đăng theo tỉ lệ đề xuất 70/30.", createdAt: "2026-12-10" },
  { id: "an-4", title: "Bảo trì định kỳ Chủ nhật", body: "Hệ thống bảo trì 02:00–03:00 sáng Chủ nhật hằng tuần. Lịch sử đọc và bookmark không bị ảnh hưởng.", createdAt: "2026-12-08" },
  { id: "an-5", title: "Quy định bình luận", body: "Bình luận văn minh, không spam link, không tiết lộ nội dung chương Premium. Vi phạm sẽ bị khóa tài khoản.", createdAt: "2026-12-05" },
  { id: "an-6", title: "Cập nhật lịch ra chương", body: "Các truyện đang ra cập nhật chương mới vào 19:00 hằng ngày.", createdAt: "2026-12-01" },
];

export const seedTransactions: Transaction[] = [
  { id: "tx-1", userName: "docgia_ha", comicTitle: "Kiếm Thánh Trọng Sinh", amount: 5000, type: "unlock", status: "done", createdAt: "2026-12-14" },
  { id: "tx-2", userName: "minh_khoi", comicTitle: "Sát Thủ Vô Danh", amount: 5000, type: "unlock", status: "done", createdAt: "2026-12-14" },
  { id: "tx-3", userName: "docgia_ha", comicTitle: "—", amount: 100000, type: "topup", status: "done", createdAt: "2026-12-13" },
  { id: "tx-4", userName: "tacgia_moi_01", comicTitle: "—", amount: 1250000, type: "withdraw", status: "pending", createdAt: "2026-12-13" },
  { id: "tx-5", userName: "nguyet_anh", comicTitle: "—", amount: 860000, type: "withdraw", status: "pending", createdAt: "2026-12-12" },
  { id: "tx-6", userName: "minh_khoi", comicTitle: "Thợ Săn Quái Vật Cấp F", amount: 5000, type: "unlock", status: "done", createdAt: "2026-12-12" },
];

export const seedComments: CommentItem[] = [
  {
    id: "cmt-1", chapterKey: "kiem-thanh-trong-sinh:1", userName: "docgia_ha",
    body: "Chương mở đầu cuốn quá, đoạn tỉnh lại ở tuổi mười sáu viết rất đã.",
    likes: 128, createdAt: "2026-12-14",
    replies: [{ id: "cmt-1-r1", userName: "minh_khoi", body: "Đồng ý, hóng chương sau xem xử lý tên đồ đệ thế nào." }],
  },
  {
    id: "cmt-2", chapterKey: "kiem-thanh-trong-sinh:1", userName: "minh_khoi",
    body: "Bìa đẹp, nét vẽ ổn. Mong ra chương đều tay.",
    likes: 64, createdAt: "2026-12-14", replies: [],
  },
  {
    id: "cmt-3", chapterKey: "sat-thu-vo-danh:1", userName: "nguyet_anh",
    body: "Quán mì nhỏ mà sát khí đầy trời, chương 1 đã thấy mùi drama rồi.",
    likes: 92, createdAt: "2026-12-13", replies: [],
  },
];

/** Thoại mẫu cho các panel trang đọc (tự viết). */
export const panelLines: string[][] = [
  ["Mười năm rồi… cuối cùng ta cũng trở lại.", "Lần này, mọi thứ sẽ khác."],
  ["Ngươi là ai? Sao lại biết bí mật đó?!", "Người mà ngươi không nên chọc vào."],
  ["Kiếm này… không thể nào!", "Nhớ cho kỹ cái tên này."],
  ["Ta không còn là kẻ yếu đuối năm xưa nữa.", "Bước tiếp theo, đến lượt các ngươi."],
  ["Dừng lại! Ngươi định làm gì?", "Đòi lại thứ thuộc về ta."],
  ["Hừ, chỉ là khởi đầu thôi.", "Trò hay còn ở phía sau."],
  ["Hết chương — hẹn gặp lại ở chương sau!", ""],
];
