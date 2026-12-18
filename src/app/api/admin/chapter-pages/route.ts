import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  adminRole,
  DEMO_READONLY_MSG,
  getServiceClient,
  MISSING_SERVICE_KEY_MSG,
} from "@/lib/supabase-admin";
import {
  extForContentType,
  listStoredPages,
  removeStorageFile,
  renumberPages,
  syncPageCount,
  uploadPageImage,
} from "@/lib/chapter-pages";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_FILES = 100;

/** write=true: chỉ admin thật; phiên demo chỉ xem bị chặn 403. */
async function guard(
  req: Request,
  write = false,
): Promise<{ sb: SupabaseClient } | { res: NextResponse }> {
  const role = await adminRole(req);
  if (!role) {
    return {
      res: NextResponse.json(
        { error: "Chưa đăng nhập admin" },
        { status: 401 },
      ),
    };
  }
  if (write && role === "demo") {
    return {
      res: NextResponse.json({ error: DEMO_READONLY_MSG }, { status: 403 }),
    };
  }
  const sb = getServiceClient();
  if (!sb) {
    return {
      res: NextResponse.json({ error: MISSING_SERVICE_KEY_MSG }, { status: 500 }),
    };
  }
  return { sb };
}

function err(e: unknown) {
  return NextResponse.json(
    { error: e instanceof Error ? e.message : "Lỗi trình sửa trang" },
    { status: 502 },
  );
}

/** GET /api/admin/chapter-pages?chapterId=... — trang đã lưu của chương. */
export async function GET(req: Request) {
  const g = await guard(req);
  if ("res" in g) return g.res;
  const chapterId = new URL(req.url).searchParams.get("chapterId")?.trim();
  if (!chapterId) {
    return NextResponse.json({ error: "Thiếu chapterId" }, { status: 400 });
  }
  try {
    const pages = await listStoredPages(g.sb, chapterId);
    return NextResponse.json({ pages });
  } catch (e) {
    return err(e);
  }
}

/**
 * POST /api/admin/chapter-pages (multipart: chapterId + files[])
 * Upload ảnh trang lên bucket, nối tiếp cuối danh sách trang đã lưu.
 */
export async function POST(req: Request) {
  const g = await guard(req, true);
  if ("res" in g) return g.res;
  try {
    const form = await req.formData();
    const chapterId = String(form.get("chapterId") ?? "").trim();
    if (!chapterId) {
      return NextResponse.json({ error: "Thiếu chapterId" }, { status: 400 });
    }
    const files = form
      .getAll("files")
      .filter((f): f is File => f instanceof File && f.size > 0);
    if (files.length === 0) {
      return NextResponse.json(
        { error: "Chưa chọn ảnh trang nào" },
        { status: 400 },
      );
    }
    if (files.length > MAX_FILES) {
      return NextResponse.json(
        { error: `Tối đa ${MAX_FILES} ảnh mỗi lần tải lên` },
        { status: 400 },
      );
    }
    for (const f of files) {
      if (!extForContentType(f.type)) {
        return NextResponse.json(
          { error: `File "${f.name}" không phải ảnh jpg/png/webp/gif/avif` },
          { status: 400 },
        );
      }
      if (f.size > MAX_FILE_BYTES) {
        return NextResponse.json(
          { error: `File "${f.name}" vượt 10MB` },
          { status: 400 },
        );
      }
    }
    const { data: chapter, error: chErr } = await g.sb
      .from("chapters")
      .select("id")
      .eq("id", chapterId)
      .maybeSingle();
    if (chErr) throw new Error(chErr.message);
    if (!chapter) {
      return NextResponse.json(
        { error: "Không tìm thấy chương trong database" },
        { status: 404 },
      );
    }

    const existing = await listStoredPages(g.sb, chapterId);
    let order = existing.length;
    for (const f of files) {
      order += 1;
      const url = await uploadPageImage(
        g.sb,
        chapterId,
        order,
        await f.arrayBuffer(),
        f.type,
      );
      const { error } = await g.sb.from("chapter_pages").insert({
        chapter_id: chapterId,
        page_index: order,
        image_url: url,
      });
      if (error) throw new Error(`Ghi trang ${order} lỗi: ${error.message}`);
    }
    await syncPageCount(g.sb, chapterId);
    const pages = await listStoredPages(g.sb, chapterId);
    return NextResponse.json({ pages, added: files.length });
  } catch (e) {
    return err(e);
  }
}

/** DELETE /api/admin/chapter-pages {pageId} — xóa 1 trang + file, đánh số lại. */
export async function DELETE(req: Request) {
  const g = await guard(req, true);
  if ("res" in g) return g.res;
  try {
    const body = (await req.json().catch(() => ({}))) as { pageId?: string };
    const pageId = String(body.pageId ?? "").trim();
    if (!pageId) {
      return NextResponse.json({ error: "Thiếu pageId" }, { status: 400 });
    }
    const { data: page, error: qErr } = await g.sb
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
    const { error: delErr } = await g.sb
      .from("chapter_pages")
      .delete()
      .eq("id", pageId);
    if (delErr) throw new Error(`Xóa trang lỗi: ${delErr.message}`);
    await removeStorageFile(g.sb, page.image_url as string);
    const remaining = await listStoredPages(g.sb, page.chapter_id as string);
    await renumberPages(g.sb, remaining);
    await syncPageCount(g.sb, page.chapter_id as string);
    const pages = await listStoredPages(g.sb, page.chapter_id as string);
    return NextResponse.json({ pages });
  } catch (e) {
    return err(e);
  }
}
