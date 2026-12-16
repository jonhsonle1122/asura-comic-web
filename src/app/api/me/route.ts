import { NextResponse } from "next/server";
import { authReader, ensureProfile, listUnlockedChapterIds } from "@/lib/premium";

export const dynamic = "force-dynamic";

/** GET /api/me — hồ sơ + số dư xu + chương đã mở của độc giả (Bearer token). */
export async function GET(req: Request) {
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
      { error: e instanceof Error ? e.message : "Lỗi lấy hồ sơ" },
      { status: 500 },
    );
  }
}
