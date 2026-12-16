import { NextResponse } from "next/server";
import {
  getServiceClient, isAdminRequest, MISSING_SERVICE_KEY_MSG,
} from "@/lib/supabase-admin";
import {
  mapAnnouncement, mapAuthor, mapCategory, mapChapter, mapComic,
  mapMailLog, mapTransaction, mapUser,
} from "@/lib/db-map";
import { getPremiumConfig } from "@/lib/premium";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/data — dữ liệu khu admin đọc bằng service role (bỏ qua RLS)
 * nên thấy đủ truyện pending/rejected/hidden, profiles, payments… mà anon
 * không đọc được. Chỉ khi có cookie admin hợp lệ.
 */
export async function GET(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Chưa đăng nhập admin" }, { status: 401 });
  }
  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({ error: MISSING_SERVICE_KEY_MSG }, { status: 500 });
  }

  const [comics, chapters, authors, categories, announcements, users,
    payments, revenues, mailLogs, crawlJobs] = await Promise.all([
    sb.from("comics").select("*").order("updated_at", { ascending: false }).limit(1000),
    sb.from("chapters").select("*").order("comic_id").order("number").limit(5000),
    sb.from("authors").select("*").order("name").limit(500),
    sb.from("categories").select("*").order("name").limit(500),
    sb.from("announcements").select("*").order("created_at", { ascending: false }).limit(100),
    sb.from("profiles").select("*").order("created_at").limit(500),
    sb.from("payments").select("*").order("created_at", { ascending: false }).limit(200),
    sb.from("revenues").select("*").order("created_at", { ascending: false }).limit(200),
    sb.from("mail_logs").select("*").order("created_at", { ascending: false }).limit(100),
    sb.from("crawl_jobs").select("*").order("created_at", { ascending: false }).limit(20),
  ]);

  const firstError = [comics, chapters, authors, categories, announcements,
    users, payments, revenues, mailLogs, crawlJobs].find((r) => r.error)?.error;
  if (firstError) {
    return NextResponse.json(
      { error: `Lỗi đọc database: ${firstError.message}` },
      { status: 502 },
    );
  }

  const premium = await getPremiumConfig(sb).catch(() => null);

  return NextResponse.json({
    ok: true,
    premium: premium
      ? {
          priceXu: premium.priceXu,
          packages: premium.packages,
          bankBin: premium.bank?.bin ?? "",
          bankAccount: premium.bank?.account ?? "",
          bankHolder: premium.bank?.holder ?? "",
        }
      : null,
    comics: (comics.data ?? []).map(mapComic),
    chapters: (chapters.data ?? []).map(mapChapter),
    authors: (authors.data ?? []).map(mapAuthor),
    categories: (categories.data ?? []).map(mapCategory),
    announcements: (announcements.data ?? []).map(mapAnnouncement),
    users: (users.data ?? []).map(mapUser),
    transactions: (payments.data ?? []).map(mapTransaction),
    revenues: revenues.data ?? [],
    mailLogs: (mailLogs.data ?? []).map(mapMailLog),
    crawlJobs: crawlJobs.data ?? [],
  });
}
