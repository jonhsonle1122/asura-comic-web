import { NextResponse } from "next/server";
import {
  getServiceClient,
  isAdminRequest,
  MISSING_SERVICE_KEY_MSG,
} from "@/lib/supabase-admin";
import {
  extForContentType,
  listStoredPages,
  removeStorageFile,
  syncPageCount,
  uploadPageImage,
} from "@/lib/chapter-pages";
import { getChapterPages } from "@/lib/mangadex";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_PAGES = 120;

/**
 * POST /api/admin/chapter-pages/import-source {chapterId}
 * Chương cào MangaDex: tải từng ảnh at-home phía server, upload vào bucket
 * chapter-pages + ghi chapter_pages, thay thế toàn bộ trang đã lưu cũ.
 * Sau bước này chương tự lưu tại web và sửa được từng trang.
 */
export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Chưa đăng nhập admin" }, { status: 401 });
  }
  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({ error: MISSING_SERVICE_KEY_MSG }, { status: 500 });
  }
  try {
    const body = (await req.json().catch(() => ({}))) as {
      chapterId?: string;
    };
    const chapterId = String(body.chapterId ?? "").trim();
    if (!chapterId) {
      return NextResponse.json({ error: "Thiếu chapterId" }, { status: 400 });
    }
    const { data: chapter, error: chErr } = await sb
      .from("chapters")
      .select("id, source_url")
      .eq("id", chapterId)
      .maybeSingle();
    if (chErr) throw new Error(chErr.message);
    if (!chapter) {
      return NextResponse.json(
        { error: "Không tìm thấy chương trong database" },
        { status: 404 },
      );
    }
    const sourceUrl = (chapter.source_url as string | null) ?? "";
    if (!sourceUrl.startsWith("mangadex:")) {
      return NextResponse.json(
        { error: "Chương này không phải chương cào từ MangaDex" },
        { status: 400 },
      );
    }
    const mangadexChapterId = sourceUrl.slice("mangadex:".length);
    const { pages: sourcePages } = await getChapterPages(mangadexChapterId);
    if (sourcePages.length === 0) {
      return NextResponse.json(
        { error: "Nguồn MangaDex không có trang ảnh cho chương này" },
        { status: 404 },
      );
    }
    if (sourcePages.length > MAX_PAGES) {
      return NextResponse.json(
        {
          error: `Chương có ${sourcePages.length} trang, vượt giới hạn nhập ${MAX_PAGES} trang/lần`,
        },
        { status: 400 },
      );
    }

    // Tải + upload từng trang trước; chỉ xóa trang cũ khi đã có bản mới đủ,
    // tránh mất trắng nếu nguồn lỗi giữa chừng.
    const uploaded: { order: number; url: string }[] = [];
    const failed: number[] = [];
    for (let i = 0; i < sourcePages.length; i++) {
      const order = i + 1;
      try {
        const res = await fetch(sourcePages[i], {
          headers: { "User-Agent": "asura-comic-web/1.0" },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const contentType =
          res.headers.get("content-type")?.split(";")[0].trim() ?? "";
        const type = extForContentType(contentType)
          ? contentType
          : "image/jpeg";
        const buf = Buffer.from(await res.arrayBuffer());
        const url = await uploadPageImage(sb, chapterId, order, buf, type);
        uploaded.push({ order, url });
      } catch {
        failed.push(order);
      }
    }
    if (failed.length > 0) {
      // Dọn file vừa upload dở, giữ nguyên trang cũ.
      for (const u of uploaded) await removeStorageFile(sb, u.url);
      return NextResponse.json(
        {
          error: `Nhập trang thất bại ở trang ${failed.join(", ")} — chưa thay đổi gì, thử lại sau`,
        },
        { status: 502 },
      );
    }

    const oldPages = await listStoredPages(sb, chapterId);
    const { error: delErr } = await sb
      .from("chapter_pages")
      .delete()
      .eq("chapter_id", chapterId);
    if (delErr) throw new Error(`Xóa trang cũ lỗi: ${delErr.message}`);
    for (const p of oldPages) await removeStorageFile(sb, p.imageUrl);

    const { error: insErr } = await sb.from("chapter_pages").insert(
      uploaded.map((u) => ({
        chapter_id: chapterId,
        page_index: u.order,
        image_url: u.url,
      })),
    );
    if (insErr) throw new Error(`Ghi trang lỗi: ${insErr.message}`);
    await syncPageCount(sb, chapterId);
    const pages = await listStoredPages(sb, chapterId);
    return NextResponse.json({ pages, imported: uploaded.length });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Lỗi nhập trang từ nguồn" },
      { status: 502 },
    );
  }
}
