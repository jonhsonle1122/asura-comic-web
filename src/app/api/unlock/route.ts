import { NextResponse } from "next/server";
import {
  authReader, ensureProfile, getPremiumConfig, XU_TO_VND,
} from "@/lib/premium";

export const dynamic = "force-dynamic";

/**
 * POST /api/unlock {chapterId} — mở khóa chương Premium trừ xu thật.
 * Luồng an toàn phía server:
 * 1. Đã mở rồi → ok, không trừ lại.
 * 2. Kiểm số dư, trừ xu bằng update có điều kiện balance_xu = số dư vừa đọc
 *    (chống trừ hai lần khi bấm trùng/đua nhau; lệch thì đọc lại một lần).
 * 3. Ghi chapter_unlocks (PK user+chapter chống trùng) — lỗi thì hoàn xu.
 * 4. Ghi payments unlock + revenues chia tác giả theo revenue_split.
 * Thiếu xu → 402 kèm balanceXu/priceXu để UI dẫn sang /wallet.
 */
export async function POST(req: Request) {
  const auth = await authReader(req);
  if (!auth) {
    return NextResponse.json(
      { error: "Đăng nhập để mở khóa chương Premium" },
      { status: 401 },
    );
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const chapterId = typeof body.chapterId === "string" ? body.chapterId.trim() : "";
  if (!chapterId) {
    return NextResponse.json({ error: "Thiếu chapterId" }, { status: 400 });
  }
  const sb = auth.sb;
  try {
    const profile = await ensureProfile(sb, auth.userId, auth.email);
    if (profile.locked) {
      return NextResponse.json({ error: "Tài khoản đang bị khóa" }, { status: 403 });
    }
    const { data: chapter, error: chErr } = await sb
      .from("chapters")
      .select("id, comic_id, number, is_premium")
      .eq("id", chapterId)
      .maybeSingle();
    if (chErr) throw new Error(chErr.message);
    if (!chapter) {
      return NextResponse.json({ error: "Không tìm thấy chương" }, { status: 404 });
    }
    if (!chapter.is_premium) {
      return NextResponse.json({ ok: true, alreadyUnlocked: true, balanceXu: profile.balanceXu });
    }
    const { data: existing } = await sb
      .from("chapter_unlocks")
      .select("chapter_id")
      .eq("user_id", auth.userId)
      .eq("chapter_id", chapterId)
      .maybeSingle();
    if (existing) {
      return NextResponse.json({ ok: true, alreadyUnlocked: true, balanceXu: profile.balanceXu });
    }

    const cfg = await getPremiumConfig(sb);
    const priceXu = cfg.priceXu;

    // Trừ xu có điều kiện chống đua: chỉ trừ khi số dư còn đúng như vừa đọc.
    let balance = profile.balanceXu;
    let deducted = false;
    for (let attempt = 0; attempt < 2 && !deducted; attempt++) {
      if (balance < priceXu) {
        return NextResponse.json(
          {
            error: `Không đủ xu: cần ${priceXu} xu, bạn có ${balance} xu`,
            balanceXu: balance,
            priceXu,
          },
          { status: 402 },
        );
      }
      const { data: updated, error: updErr } = await sb
        .from("profiles")
        .update({ balance_xu: balance - priceXu })
        .eq("id", auth.userId)
        .eq("balance_xu", balance)
        .select("balance_xu");
      if (updErr) throw new Error(updErr.message);
      if (updated?.length) {
        deducted = true;
        balance = Number(updated[0].balance_xu);
      } else {
        const { data: fresh } = await sb
          .from("profiles")
          .select("balance_xu")
          .eq("id", auth.userId)
          .single();
        balance = Number(fresh?.balance_xu ?? 0);
      }
    }
    if (!deducted) {
      return NextResponse.json(
        { error: "Số dư vừa thay đổi, thử mở khóa lại", balanceXu: balance, priceXu },
        { status: 409 },
      );
    }

    const { error: unlockErr } = await sb.from("chapter_unlocks").insert({
      user_id: auth.userId,
      chapter_id: chapterId,
      amount_vnd: priceXu * XU_TO_VND,
      amount_xu: priceXu,
    });
    if (unlockErr) {
      // Hoàn xu nếu ghi mở khóa thất bại (vd đã mở ở request song song).
      await sb
        .from("profiles")
        .update({ balance_xu: balance + priceXu })
        .eq("id", auth.userId)
        .eq("balance_xu", balance);
      if (/duplicate|unique|primary/i.test(unlockErr.message)) {
        return NextResponse.json({ ok: true, alreadyUnlocked: true, balanceXu: balance + priceXu });
      }
      throw new Error(unlockErr.message);
    }

    const { data: comic } = await sb
      .from("comics")
      .select("id, title, author_id")
      .eq("id", chapter.comic_id)
      .maybeSingle();
    await sb.from("payments").insert({
      user_id: auth.userId,
      user_name: profile.displayName || profile.email,
      comic_title: comic?.title ?? "",
      amount_vnd: priceXu * XU_TO_VND,
      amount_xu: priceXu,
      type: "unlock",
      status: "done",
    });
    const grossVnd = priceXu * XU_TO_VND;
    const authorShareVnd = Math.round(grossVnd * cfg.authorShare);
    await sb.from("revenues").insert({
      comic_id: chapter.comic_id,
      author_id: comic?.author_id ?? null,
      gross_vnd: grossVnd,
      author_share_vnd: authorShareVnd,
      platform_share_vnd: grossVnd - authorShareVnd,
      period: new Date().toISOString().slice(0, 7),
    });

    return NextResponse.json({ ok: true, alreadyUnlocked: false, balanceXu: balance, priceXu });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Lỗi mở khóa chương" },
      { status: 500 },
    );
  }
}
