import type { SupabaseClient } from "@supabase/supabase-js";

/** Bucket Supabase Storage chứa ảnh trang chương đã lưu tại web. */
export const CHAPTER_PAGES_BUCKET = "chapter-pages";

export interface StoredPage {
  id: string;
  chapterId: string;
  pageIndex: number;
  imageUrl: string;
}

interface PageRow {
  id: string;
  chapter_id: string;
  page_index: number;
  image_url: string;
}

export function mapPage(r: PageRow): StoredPage {
  return {
    id: r.id,
    chapterId: r.chapter_id,
    pageIndex: r.page_index,
    imageUrl: r.image_url,
  };
}

/** Danh sách trang đã lưu của chương, sắp theo thứ tự đọc. */
export async function listStoredPages(
  sb: SupabaseClient,
  chapterId: string,
): Promise<StoredPage[]> {
  const { data, error } = await sb
    .from("chapter_pages")
    .select("*")
    .eq("chapter_id", chapterId)
    .order("page_index", { ascending: true });
  if (error) throw new Error(`Đọc danh sách trang lỗi: ${error.message}`);
  return (data as PageRow[]).map(mapPage);
}

/** Cập nhật chapters.page_count = số trang thật đang lưu. */
export async function syncPageCount(
  sb: SupabaseClient,
  chapterId: string,
): Promise<number> {
  const { count, error } = await sb
    .from("chapter_pages")
    .select("id", { count: "exact", head: true })
    .eq("chapter_id", chapterId);
  if (error) throw new Error(`Đếm trang lỗi: ${error.message}`);
  const total = count ?? 0;
  if (total > 0) {
    const { error: upErr } = await sb
      .from("chapters")
      .update({ page_count: total })
      .eq("id", chapterId);
    if (upErr) throw new Error(`Cập nhật page_count lỗi: ${upErr.message}`);
  }
  return total;
}

/**
 * Đánh số lại page_index liên tục 1..N theo đúng thứ tự mảng pages.
 * unique(chapter_id, page_index) nên đẩy tạm +100000 trước tránh đụng nhau.
 */
export async function renumberPages(
  sb: SupabaseClient,
  pages: StoredPage[],
): Promise<void> {
  for (const p of pages) {
    const { error } = await sb
      .from("chapter_pages")
      .update({ page_index: p.pageIndex + 100000 })
      .eq("id", p.id);
    if (error) throw new Error(`Đánh số trang lỗi: ${error.message}`);
  }
  for (let i = 0; i < pages.length; i++) {
    const { error } = await sb
      .from("chapter_pages")
      .update({ page_index: i + 1 })
      .eq("id", pages[i].id);
    if (error) throw new Error(`Đánh số trang lỗi: ${error.message}`);
  }
}

/** Trích đường dẫn file trong bucket từ public URL; null nếu không phải file của bucket này. */
export function storagePathFromUrl(imageUrl: string): string | null {
  const marker = `/storage/v1/object/public/${CHAPTER_PAGES_BUCKET}/`;
  const idx = imageUrl.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(imageUrl.slice(idx + marker.length));
}

/** Xóa file khỏi bucket (best-effort: lỗi không chặn thao tác chính). */
export async function removeStorageFile(
  sb: SupabaseClient,
  imageUrl: string,
): Promise<void> {
  const path = storagePathFromUrl(imageUrl);
  if (!path) return;
  await sb.storage.from(CHAPTER_PAGES_BUCKET).remove([path]);
}

const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

export function extForContentType(contentType: string): string | null {
  return EXT_BY_TYPE[contentType.split(";")[0].trim().toLowerCase()] ?? null;
}

/** Upload 1 ảnh lên bucket, trả public URL. Đường dẫn: {chapterId}/{order}-{ts}-{rand}.{ext} */
export async function uploadPageImage(
  sb: SupabaseClient,
  chapterId: string,
  order: number,
  data: ArrayBuffer | Buffer,
  contentType: string,
): Promise<string> {
  const ext = extForContentType(contentType) ?? "jpg";
  const rand = Math.random().toString(36).slice(2, 8);
  const path = `${chapterId}/${order}-${Date.now()}-${rand}.${ext}`;
  const { error } = await sb.storage
    .from(CHAPTER_PAGES_BUCKET)
    .upload(path, data, { contentType, upsert: false });
  if (error) {
    throw new Error(
      `Upload ảnh lỗi: ${error.message}. Đã chạy supabase/storage-chapter-pages.sql để tạo bucket chưa?`,
    );
  }
  const { data: pub } = sb.storage
    .from(CHAPTER_PAGES_BUCKET)
    .getPublicUrl(path);
  return pub.publicUrl;
}
