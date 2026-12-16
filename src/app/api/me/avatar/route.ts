import { NextResponse } from "next/server";
import { authReader, ensureProfile, mapProfile } from "@/lib/premium";
import {
  CHAPTER_PAGES_BUCKET,
  extForContentType,
  removeStorageFile,
} from "@/lib/chapter-pages";

export const dynamic = "force-dynamic";

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

const unauthorized = () =>
  NextResponse.json(
    { error: "Chưa đăng nhập hoặc phiên đã hết hạn" },
    { status: 401 },
  );

/**
 * POST /api/me/avatar (multipart, field "file") — upload ảnh đại diện
 * (≤2MB, jpg/png/webp) lên bucket chapter-pages thư mục
 * avatars/{userId}/... bằng service role, ghi profiles.avatar_url,
 * xóa file avatar cũ nếu là file của bucket này.
 */
export async function POST(req: Request) {
  const auth = await authReader(req);
  if (!auth) return unauthorized();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Thiếu file ảnh (field 'file')" }, { status: 400 });
  }
  const contentType = file.type.split(";")[0].trim().toLowerCase();
  if (!ALLOWED.has(contentType)) {
    return NextResponse.json(
      { error: "Ảnh đại diện chỉ nhận jpg, png hoặc webp" },
      { status: 400 },
    );
  }
  if (file.size === 0 || file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "Ảnh đại diện phải nhỏ hơn hoặc bằng 2MB" },
      { status: 400 },
    );
  }
  try {
    const profile = await ensureProfile(auth.sb, auth.userId, auth.email);
    const ext = extForContentType(contentType) ?? "jpg";
    const rand = Math.random().toString(36).slice(2, 8);
    const path = `avatars/${auth.userId}/${Date.now()}-${rand}.${ext}`;
    const { error: upErr } = await auth.sb.storage
      .from(CHAPTER_PAGES_BUCKET)
      .upload(path, await file.arrayBuffer(), { contentType, upsert: false });
    if (upErr) {
      return NextResponse.json(
        {
          error: `Upload ảnh lỗi: ${upErr.message}. Đã chạy supabase/storage-chapter-pages.sql để tạo bucket chưa?`,
        },
        { status: 500 },
      );
    }
    const { data: pub } = auth.sb.storage
      .from(CHAPTER_PAGES_BUCKET)
      .getPublicUrl(path);
    const { data, error } = await auth.sb
      .from("profiles")
      .update({ avatar_url: pub.publicUrl })
      .eq("id", auth.userId)
      .select("*")
      .single();
    if (error) {
      await auth.sb.storage.from(CHAPTER_PAGES_BUCKET).remove([path]);
      const hint = /avatar_url/.test(error.message)
        ? " — đã chạy supabase/add-profile.sql để thêm cột avatar_url chưa?"
        : "";
      return NextResponse.json(
        { error: `Lưu ảnh đại diện lỗi: ${error.message}${hint}` },
        { status: 500 },
      );
    }
    if (profile.avatarUrl) await removeStorageFile(auth.sb, profile.avatarUrl);
    return NextResponse.json({ ok: true, profile: mapProfile(data) });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Lỗi upload ảnh đại diện" },
      { status: 500 },
    );
  }
}

/** DELETE /api/me/avatar — xóa ảnh đại diện, về chữ cái đầu mặc định. */
export async function DELETE(req: Request) {
  const auth = await authReader(req);
  if (!auth) return unauthorized();
  try {
    const profile = await ensureProfile(auth.sb, auth.userId, auth.email);
    const { data, error } = await auth.sb
      .from("profiles")
      .update({ avatar_url: null })
      .eq("id", auth.userId)
      .select("*")
      .single();
    if (error) {
      const hint = /avatar_url/.test(error.message)
        ? " — đã chạy supabase/add-profile.sql để thêm cột avatar_url chưa?"
        : "";
      return NextResponse.json(
        { error: `Xóa ảnh đại diện lỗi: ${error.message}${hint}` },
        { status: 500 },
      );
    }
    if (profile.avatarUrl) await removeStorageFile(auth.sb, profile.avatarUrl);
    return NextResponse.json({ ok: true, profile: mapProfile(data) });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Lỗi xóa ảnh đại diện" },
      { status: 500 },
    );
  }
}
