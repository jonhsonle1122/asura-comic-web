import { NextResponse } from "next/server";
import { authReader, ensureProfile, listUnlockedChapterIds } from "@/lib/premium";

export const dynamic = "force-dynamic";

/**
 * POST /api/me/bootstrap — tạo dòng profiles lần đầu đăng nhập
 * (role reader, 0 xu) phía server; client không tự ghi role/balance.
 */
export async function POST(req: Request) {
  const auth = await authReader(req);
  if (!auth) {
    return NextResponse.json(
      { error: "Chưa đăng nhập hoặc phiên đã hết hạn" },
      { status: 401 },
    );
  }
  try {
    const profile = await ensureProfile(auth.sb, auth.userId, auth.email);
    const unlockedChapterIds = await listUnlockedChapterIds(auth.sb, auth.userId);
    return NextResponse.json({ ok: true, profile, unlockedChapterIds });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Lỗi tạo hồ sơ" },
      { status: 500 },
    );
  }
}
