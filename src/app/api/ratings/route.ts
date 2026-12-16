import { NextResponse } from "next/server";
import {
  getServiceClient, MISSING_SERVICE_KEY_MSG,
} from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

/**
 * POST /api/ratings {comicId, stars, prevStars}
 * Khách chưa đăng nhập chấm sao: bảng ratings có PK (user_id, comic_id) nên
 * không ghi được dòng user_id null. Thay vào đó cập nhật trực tiếp
 * comics.rating (thang 10) + rating_count theo trung bình có trọng số.
 * stars=0 nghĩa là hủy đánh giá cũ (prevStars là sao đã chấm trước đó).
 * Giới hạn: chưa chặn được chấm nhiều lần từ nhiều máy khi chưa có đăng
 * nhập; client giữ myRatings trong localStorage để tránh chấm lại cùng máy.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const comicId = typeof body.comicId === "string" ? body.comicId.trim() : "";
  const stars = Math.floor(Number(body.stars));
  const prevStars = Math.floor(Number(body.prevStars ?? 0));
  if (!comicId || comicId.length > 200) {
    return NextResponse.json({ error: "Thiếu comicId" }, { status: 400 });
  }
  if (!Number.isFinite(stars) || stars < 0 || stars > 5) {
    return NextResponse.json({ error: "Sao phải từ 0–5 (0 = hủy đánh giá)" }, { status: 400 });
  }
  if (!Number.isFinite(prevStars) || prevStars < 0 || prevStars > 5) {
    return NextResponse.json({ error: "prevStars không hợp lệ" }, { status: 400 });
  }
  if (stars === 0 && prevStars === 0) {
    return NextResponse.json({ error: "Chưa có đánh giá để hủy" }, { status: 400 });
  }

  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({ error: MISSING_SERVICE_KEY_MSG }, { status: 500 });
  }
  const { data: comic, error: e1 } = await sb.from("comics")
    .select("rating, rating_count").eq("id", comicId).maybeSingle();
  if (e1) return NextResponse.json({ error: `Lỗi đọc truyện: ${e1.message}` }, { status: 502 });
  if (!comic) return NextResponse.json({ error: "Không tìm thấy truyện" }, { status: 404 });

  const avg = Number(comic.rating ?? 0); // thang 10
  const count = Number(comic.rating_count ?? 0);
  let newAvg = avg;
  let newCount = count;
  if (prevStars === 0 && stars > 0) {
    newAvg = (avg * count + stars * 2) / (count + 1);
    newCount = count + 1;
  } else if (prevStars > 0 && stars === 0) {
    newAvg = count > 1 ? (avg * count - prevStars * 2) / (count - 1) : 0;
    newCount = Math.max(count - 1, 0);
  } else if (prevStars > 0 && stars > 0 && count > 0) {
    newAvg = (avg * count - prevStars * 2 + stars * 2) / count;
  }
  newAvg = Math.round(Math.min(Math.max(newAvg, 0), 10) * 10) / 10;

  const { error: e2 } = await sb.from("comics")
    .update({ rating: newAvg, rating_count: newCount }).eq("id", comicId);
  if (e2) return NextResponse.json({ error: `Lỗi lưu đánh giá: ${e2.message}` }, { status: 502 });
  return NextResponse.json({ ok: true, rating: newAvg, ratingCount: newCount });
}
