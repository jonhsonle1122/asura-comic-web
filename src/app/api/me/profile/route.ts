import { NextResponse } from "next/server";
import { authReader, ensureProfile, mapProfile } from "@/lib/premium";

export const dynamic = "force-dynamic";

const unauthorized = () =>
  NextResponse.json(
    { error: "Chưa đăng nhập hoặc phiên đã hết hạn" },
    { status: 401 },
  );

/**
 * GET /api/me/profile — hồ sơ độc giả + chương đã mở khóa (kèm tên
 * truyện/chương để bấm vào đọc) + 10 giao dịch xu gần nhất.
 */
export async function GET(req: Request) {
  const auth = await authReader(req);
  if (!auth) return unauthorized();
  try {
    const profile = await ensureProfile(auth.sb, auth.userId, auth.email);
    const [unlocks, payments] = await Promise.all([
      auth.sb
        .from("chapter_unlocks")
        .select("chapter_id, amount_xu, created_at")
        .eq("user_id", auth.userId)
        .order("created_at", { ascending: false })
        .limit(200),
      auth.sb
        .from("payments")
        .select("*")
        .eq("user_id", auth.userId)
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    const chapterIds = (unlocks.data ?? []).map((r) => String(r.chapter_id));
    const chapters = chapterIds.length
      ? (
          await auth.sb
            .from("chapters")
            .select("id, comic_id, number, title")
            .in("id", chapterIds)
        ).data ?? []
      : [];
    const comicIds = [...new Set(chapters.map((c) => String(c.comic_id)))];
    const comics = comicIds.length
      ? (
          await auth.sb
            .from("comics")
            .select("id, slug, title, cover_url, hue")
            .in("id", comicIds)
        ).data ?? []
      : [];
    const comicById = new Map(comics.map((c) => [String(c.id), c]));
    const chapterById = new Map(chapters.map((c) => [String(c.id), c]));

    const unlockedChapters = (unlocks.data ?? [])
      .map((u) => {
        const ch = chapterById.get(String(u.chapter_id));
        const comic = ch ? comicById.get(String(ch.comic_id)) : undefined;
        if (!ch || !comic) return null;
        return {
          chapterId: String(u.chapter_id),
          comicSlug: String(comic.slug),
          comicTitle: String(comic.title),
          coverUrl: comic.cover_url ? String(comic.cover_url) : "",
          hue: Number(comic.hue ?? 262),
          chapterNumber: Number(ch.number),
          chapterTitle: String(ch.title ?? ""),
          amountXu: Number(u.amount_xu ?? 0),
          unlockedAt: String(u.created_at ?? "").slice(0, 10),
        };
      })
      .filter(Boolean);

    return NextResponse.json({
      ok: true,
      profile,
      unlockedChapters,
      payments: (payments.data ?? []).map((r) => ({
        id: String(r.id),
        type: String(r.type),
        status: String(r.status),
        amountVnd: Number(r.amount_vnd ?? 0),
        amountXu: Number(r.amount_xu ?? 0),
        comicTitle: String(r.comic_title ?? ""),
        createdAt: String(r.created_at ?? "").slice(0, 10),
      })),
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Lỗi lấy hồ sơ" },
      { status: 500 },
    );
  }
}

/**
 * PATCH /api/me/profile {displayName?, avatarUrl?} — chỉ sửa tên hiển thị
 * và ảnh đại diện của chính mình. role/balance_xu/locked API không nhận
 * (trigger DB cũng chặn); gửi kèm là 400 để không ai tưởng sửa được.
 */
export async function PATCH(req: Request) {
  const auth = await authReader(req);
  if (!auth) return unauthorized();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  for (const forbidden of ["role", "balanceXu", "balance_xu", "locked", "email", "id"]) {
    if (forbidden in body) {
      return NextResponse.json(
        { error: `Không được sửa trường ${forbidden} qua hồ sơ` },
        { status: 400 },
      );
    }
  }
  const patch: Record<string, unknown> = {};
  if ("displayName" in body) {
    const name = String(body.displayName ?? "").trim();
    if (!name || name.length > 50) {
      return NextResponse.json(
        { error: "Tên hiển thị phải từ 1 đến 50 ký tự" },
        { status: 400 },
      );
    }
    patch.display_name = name;
  }
  if ("avatarUrl" in body) {
    const url = String(body.avatarUrl ?? "").trim();
    if (url && (url.length > 500 || !/^https:\/\//i.test(url))) {
      return NextResponse.json(
        { error: "URL ảnh đại diện phải bắt đầu bằng https:// và tối đa 500 ký tự" },
        { status: 400 },
      );
    }
    patch.avatar_url = url || null;
  }
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "Không có gì để cập nhật" }, { status: 400 });
  }
  try {
    await ensureProfile(auth.sb, auth.userId, auth.email);
    const { data, error } = await auth.sb
      .from("profiles")
      .update(patch)
      .eq("id", auth.userId)
      .select("*")
      .single();
    if (error) {
      const hint = /avatar_url/.test(error.message)
        ? " — đã chạy supabase/add-profile.sql để thêm cột avatar_url chưa?"
        : "";
      return NextResponse.json(
        { error: `Cập nhật hồ sơ lỗi: ${error.message}${hint}` },
        { status: 500 },
      );
    }
    return NextResponse.json({ ok: true, profile: mapProfile(data) });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Lỗi cập nhật hồ sơ" },
      { status: 500 },
    );
  }
}
