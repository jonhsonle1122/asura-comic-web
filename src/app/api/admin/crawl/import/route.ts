import { NextResponse } from "next/server";
import {
  authorOf, coverUrlOf, getChapterPages, getManga, getViChapters,
  pickDescription, pickTitle, sleep, slugify,
} from "@/lib/mangadex";
import {
  getServiceClient, isAdminRequest, MISSING_SERVICE_KEY_MSG,
} from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_CHAPTERS_CAP = 50;

/**
 * POST /api/admin/crawl/import {mangadexId, maxChapters?}
 * Cào 1 truyện từ MangaDex: metadata + bìa thật + tối đa 50 chapter tiếng Việt.
 * Chỉ lưu chapterId MangaDex vào chapters.source_url ('mangadex:{id}') vì
 * URL ảnh at-home hết hạn ~15 phút — trang đọc lấy ảnh tươi khi đọc.
 */
export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Chưa đăng nhập admin" }, { status: 401 });
  }
  const body = await req.json().catch(() => ({}));
  const mangadexId = String(body.mangadexId ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(mangadexId)) {
    return NextResponse.json({ error: "mangadexId không hợp lệ" }, { status: 400 });
  }
  const maxChapters = Math.min(
    Math.max(Number(body.maxChapters) || MAX_CHAPTERS_CAP, 1),
    MAX_CHAPTERS_CAP,
  );

  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({ error: MISSING_SERVICE_KEY_MSG }, { status: 500 });
  }

  const log: string[] = [];
  const startedAt = new Date().toISOString();
  try {
    /* 1. Metadata truyện */
    const manga = await getManga(mangadexId);
    const title = pickTitle(manga);
    const coverUrl = coverUrlOf(manga);
    const author = authorOf(manga);
    const status = manga.attributes.status === "completed" ? "completed" : "ongoing";
    log.push(`Truyện: “${title}” (${status})${author ? ` — tác giả ${author.name}` : ""}`);

    /* 2. Chapter tiếng Việt: lọc số nguyên, có ảnh, trùng số giữ bản mới nhất */
    const feed = await getViChapters(mangadexId);
    log.push(`MangaDex có ${feed.length} chapter tiếng Việt`);
    const byNumber = new Map<number, (typeof feed)[number]>();
    let skippedInvalid = 0;
    for (const ch of feed) {
      const num = Number(ch.attributes.chapter);
      if (
        ch.attributes.chapter == null || !Number.isInteger(num) || num < 0 ||
        ch.attributes.pages <= 0 || ch.attributes.externalUrl
      ) {
        skippedInvalid++;
        continue;
      }
      const cur = byNumber.get(num);
      if (!cur || ch.attributes.publishAt > cur.attributes.publishAt) {
        byNumber.set(num, ch);
      }
    }
    const sorted = [...byNumber.entries()].sort((a, b) => a[0] - b[0]);
    const selected = sorted.slice(0, maxChapters);
    log.push(
      `Hợp lệ ${sorted.length} chương (bỏ ${skippedInvalid} chương lẻ/không ảnh/link ngoài), ` +
      `cào ${selected.length} chương đầu (giới hạn ${maxChapters}/lần)`,
    );
    if (!selected.length) {
      return NextResponse.json(
        { error: "Truyện này chưa có chapter tiếng Việt đọc được trên MangaDex", log },
        { status: 422 },
      );
    }

    /* 3. Xác thực từng chapter qua at-home (lấy page_count thật), nghỉ 250ms/request */
    const chapterRows: Record<string, unknown>[] = [];
    let skippedAtHome = 0;
    for (const [num, ch] of selected) {
      try {
        const { pages } = await getChapterPages(ch.id);
        if (!pages.length) { skippedAtHome++; continue; }
        chapterRows.push({
          id: `md-ch-${ch.id}`,
          comic_id: `md-${mangadexId}`,
          number: num,
          title: ch.attributes.title?.trim() || `Chương ${num}`,
          is_premium: false,
          page_count: pages.length,
          source_url: `mangadex:${ch.id}`,
          created_at: ch.attributes.publishAt,
        });
      } catch {
        skippedAtHome++;
        log.push(`⚠ Chương ${num}: at-home lỗi, bỏ qua`);
      }
      await sleep(250);
    }
    if (skippedAtHome) log.push(`Bỏ qua ${skippedAtHome} chương lỗi at-home`);
    if (!chapterRows.length) {
      return NextResponse.json(
        { error: "Không lấy được ảnh chương nào từ MangaDex", log },
        { status: 502 },
      );
    }

    /* 4. Ghi Supabase bằng service role */
    await sb.from("crawl_sources").upsert(
      { id: "src-mangadex", name: "MangaDex API (bản dịch cộng đồng)", base_url: "https://api.mangadex.org" },
      { onConflict: "id" },
    );

    // Thể loại từ tags (genre/theme)
    const tags = (manga.attributes.tags ?? []).filter(
      (t) => t.attributes.group === "genre" || t.attributes.group === "theme",
    );
    const categoryIds: string[] = [];
    for (const t of tags.slice(0, 8)) {
      const name = t.attributes.name.en ?? Object.values(t.attributes.name)[0];
      if (!name) continue;
      const slug = slugify(name);
      const id = `md-cat-${slug}`;
      const { error } = await sb.from("categories").upsert(
        { id, name, slug }, { onConflict: "id" },
      );
      if (!error) categoryIds.push(id);
    }

    // Tác giả
    let authorId: string | null = null;
    if (author) {
      authorId = `md-au-${author.id.slice(0, 8)}`;
      const { error } = await sb.from("authors").upsert(
        { id: authorId, name: author.name }, { onConflict: "id" },
      );
      if (error) authorId = null;
    }

    // Slug: giữ slug cũ nếu truyện đã có; tránh trùng slug truyện khác
    const comicId = `md-${mangadexId}`;
    const { data: existing } = await sb
      .from("comics").select("slug").eq("id", comicId).maybeSingle();
    let slug = existing?.slug as string | undefined;
    if (!slug) {
      slug = slugify(title) || `mangadex-${mangadexId.slice(0, 8)}`;
      const { data: slugTaken } = await sb
        .from("comics").select("id").eq("slug", slug).maybeSingle();
      if (slugTaken) slug = `${slug}-${mangadexId.slice(0, 8)}`;
    }

    const { error: comicErr } = await sb.from("comics").upsert(
      {
        id: comicId,
        slug,
        title,
        author_id: authorId,
        category_ids: categoryIds,
        synopsis: pickDescription(manga),
        status,
        cover_url: coverUrl,
        submitted_by: "crawler-mangadex",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    );
    if (comicErr) throw new Error(`Ghi comics lỗi: ${comicErr.message}`);

    // Đếm chương đã có để báo added/skipped thật
    const { data: oldChapters } = await sb
      .from("chapters").select("id").eq("comic_id", comicId);
    const oldIds = new Set((oldChapters ?? []).map((r) => String(r.id)));
    const chaptersAdded = chapterRows.filter((r) => !oldIds.has(String(r.id))).length;
    const chaptersSkipped =
      chapterRows.length - chaptersAdded + skippedInvalid + skippedAtHome;

    const { error: chErr } = await sb
      .from("chapters").upsert(chapterRows, { onConflict: "id" });
    if (chErr) throw new Error(`Ghi chapters lỗi: ${chErr.message}`);
    log.push(`✅ Đã ghi truyện + ${chapterRows.length} chương (mới ${chaptersAdded}, đã có/bỏ qua ${chaptersSkipped})`);

    await sb.from("crawl_jobs").insert({
      source_id: "src-mangadex",
      comic_id: comicId,
      status: "done",
      chapters_added: chaptersAdded,
      chapters_skipped: chaptersSkipped,
      log: log.join("\n"),
      started_at: startedAt,
      finished_at: new Date().toISOString(),
    });

    return NextResponse.json({
      comicId,
      comicSlug: slug,
      title,
      chaptersAdded,
      chaptersSkipped,
      totalViChapters: sorted.length,
      log,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Lỗi cào truyện";
    log.push(`❌ ${msg}`);
    await sb.from("crawl_jobs").insert({
      source_id: "src-mangadex",
      status: "failed",
      chapters_added: 0,
      chapters_skipped: 0,
      log: log.join("\n"),
      started_at: startedAt,
      finished_at: new Date().toISOString(),
    }).then(() => undefined, () => undefined);
    return NextResponse.json({ error: msg, log }, { status: 502 });
  }
}
