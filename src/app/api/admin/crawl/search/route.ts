import { NextResponse } from "next/server";
import { coverUrlOf, pickDescription, pickTitle, searchManga } from "@/lib/mangadex";
import { isAdminRequest } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

/** POST /api/admin/crawl/search {keyword} — tìm truyện trên MangaDex (có bản dịch vi). */
export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Chưa đăng nhập admin" }, { status: 401 });
  }
  const { keyword } = await req.json().catch(() => ({ keyword: "" }));
  const kw = String(keyword ?? "").trim();
  if (!kw) {
    return NextResponse.json({ error: "Nhập từ khóa trước đã" }, { status: 400 });
  }
  try {
    const list = await searchManga(kw);
    return NextResponse.json({
      results: list.map((m) => ({
        mangadexId: m.id,
        title: pickTitle(m),
        coverUrl: coverUrlOf(m),
        status: m.attributes.status ?? "ongoing",
        year: m.attributes.year ?? null,
        description: pickDescription(m).slice(0, 220),
      })),
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Lỗi gọi MangaDex" },
      { status: 502 },
    );
  }
}
