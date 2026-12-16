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
  uploadPageImage,
} from "@/lib/chapter-pages";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_FILE_BYTES = 10 * 1024 * 1024;

/**
 * POST /api/admin/chapter-pages/replace (multipart: pageId + file)
 * Thay ảnh của 1 trang: upload file mới, cập nhật image_url, xóa file cũ.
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
    const form = await req.formData();
    const pageId = String(form.get("pageId") ?? "").trim();
    const file = form.get("file");
    if (!pageId || !(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: "Thiếu pageId hoặc file ảnh" },
        { status: 400 },
      );
    }
    if (!extForContentType(file.type)) {
      return NextResponse.json(
        { error: "File không phải ảnh jpg/png/webp/gif/avif" },
        { status: 400 },
      );
    }
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: "File vượt 10MB" }, { status: 400 });
    }
    const { data: page, error: qErr } = await sb
      .from("chapter_pages")
      .select("*")
      .eq("id", pageId)
      .maybeSingle();
    if (qErr) throw new Error(qErr.message);
    if (!page) {
      return NextResponse.json(
        { error: "Không tìm thấy trang trong database" },
        { status: 404 },
      );
    }
    const url = await uploadPageImage(
      sb,
      page.chapter_id as string,
      page.page_index as number,
      await file.arrayBuffer(),
      file.type,
    );
    const { error: upErr } = await sb
      .from("chapter_pages")
      .update({ image_url: url })
      .eq("id", pageId);
    if (upErr) throw new Error(`Cập nhật trang lỗi: ${upErr.message}`);
    await removeStorageFile(sb, page.image_url as string);
    const pages = await listStoredPages(sb, page.chapter_id as string);
    return NextResponse.json({ pages });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Lỗi thay ảnh trang" },
      { status: 502 },
    );
  }
}
