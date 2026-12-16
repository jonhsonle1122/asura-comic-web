import { NextResponse } from "next/server";
import {
  getServiceClient, isAdminRequest, MISSING_SERVICE_KEY_MSG,
} from "@/lib/supabase-admin";
import {
  embedTexts, hasGeminiKey, MISSING_GEMINI_KEY_MSG,
} from "@/lib/gemini";
import { comicEmbedText, type SearchableComic } from "@/lib/search-core";
import { mapComic } from "@/lib/db-map";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const BATCH_LIMIT = 100;

/**
 * Admin tạo embedding AI cho kho truyện:
 * POST /api/admin/embeddings {force?: boolean}
 * Nhúng tiêu đề + thể loại + tác giả + mô tả của truyện published chưa
 * có embedding hoặc embedding cũ hơn lần sửa truyện gần nhất
 * (force=true nhúng lại toàn bộ). Tối đa 100 truyện/lần gọi.
 */
export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Chưa đăng nhập admin" }, { status: 401 });
  }
  if (!(await hasGeminiKey())) {
    return NextResponse.json({ error: MISSING_GEMINI_KEY_MSG }, { status: 500 });
  }
  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({ error: MISSING_SERVICE_KEY_MSG }, { status: 500 });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const force = body.force === true;

  const [cats, authors] = await Promise.all([
    sb.from("categories").select("id,name"),
    sb.from("authors").select("id,name"),
  ]);
  const catName = new Map((cats.data ?? []).map((c) => [String(c.id), String(c.name)]));
  const authorName = new Map(
    (authors.data ?? []).map((a) => [String(a.id), String(a.name)]),
  );

  const { data, error } = await sb.from("comics")
    .select("*, embedding, embedding_updated_at")
    .in("status", ["ongoing", "completed"]);
  if (error) {
    return NextResponse.json(
      {
        error:
          "Chưa đọc được cột embedding — chạy supabase/add-embedding.sql " +
          `trong Supabase SQL Editor trước. Chi tiết: ${error.message}`,
      },
      { status: 500 },
    );
  }
  const rows = data ?? [];
  const stale = rows.filter((r: Record<string, unknown>) => {
    if (force) return true;
    if (!Array.isArray(r.embedding) || r.embedding.length === 0) return true;
    const embAt = r.embedding_updated_at ? String(r.embedding_updated_at) : "";
    const updatedAt = r.updated_at ? String(r.updated_at) : "";
    return !embAt || embAt < updatedAt;
  });
  const batch = stale.slice(0, BATCH_LIMIT);
  if (batch.length === 0) {
    return NextResponse.json({
      ok: true, processed: 0, remaining: 0, total: rows.length,
      message: "Mọi truyện đã có embedding mới nhất, không cần tạo lại.",
    });
  }

  const items: SearchableComic[] = batch.map((r: Record<string, unknown>) => {
    const comic = mapComic(r);
    return {
      comic,
      authorName: authorName.get(comic.authorId) ?? "",
      categoryNames: comic.categoryIds
        .map((id) => catName.get(id))
        .filter((x): x is string => Boolean(x)),
    };
  });

  let vectors: number[][];
  try {
    vectors = await embedTexts(items.map(comicEmbedText), "RETRIEVAL_DOCUMENT");
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Lỗi Gemini embedding" },
      { status: 502 },
    );
  }

  const now = new Date().toISOString();
  let processed = 0;
  const failures: string[] = [];
  for (let i = 0; i < batch.length; i++) {
    const { error: upErr } = await sb.from("comics")
      .update({ embedding: vectors[i], embedding_updated_at: now })
      .eq("id", items[i].comic.id);
    if (upErr) failures.push(`${items[i].comic.title}: ${upErr.message}`);
    else processed++;
  }
  return NextResponse.json({
    ok: failures.length === 0,
    processed,
    remaining: stale.length - batch.length,
    total: rows.length,
    failures,
    message:
      `Đã tạo embedding cho ${processed}/${batch.length} truyện` +
      (stale.length > batch.length
        ? `, còn ${stale.length - batch.length} truyện — bấm lại để xử lý tiếp.`
        : "."),
  });
}
