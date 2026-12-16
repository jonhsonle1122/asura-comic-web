import { getServiceClient } from "./supabase-admin";
import { mapComic } from "./db-map";
import { seedAuthors, seedCategories, seedComics } from "./seed";
import type { SearchableComic } from "./search-core";

/**
 * Nạp kho truyện phía server cho tìm kiếm/gợi ý: ưu tiên Supabase thật
 * (service role, gồm cột embedding nếu đã chạy add-embedding.sql),
 * chưa cấu hình database thì dùng seed mẫu để tính năng vẫn chạy.
 * Cột embedding chưa tồn tại → tự đọc lại không có cột đó, không lỗi.
 */
export async function loadCatalog(): Promise<{
  items: SearchableComic[];
  source: "supabase" | "seed";
  hasEmbeddingColumn: boolean;
}> {
  const sb = getServiceClient();
  if (sb) {
    const [cats, authors] = await Promise.all([
      sb.from("categories").select("id,name"),
      sb.from("authors").select("id,name"),
    ]);
    const catName = new Map((cats.data ?? []).map((c) => [String(c.id), String(c.name)]));
    const authorName = new Map(
      (authors.data ?? []).map((a) => [String(a.id), String(a.name)]),
    );
    let hasEmbeddingColumn = true;
    let res = await sb.from("comics")
      .select("*, embedding")
      .in("status", ["ongoing", "completed"]);
    if (res.error) {
      // Chưa chạy supabase/add-embedding.sql → đọc không có cột embedding.
      hasEmbeddingColumn = false;
      res = await sb.from("comics")
        .select("*")
        .in("status", ["ongoing", "completed"]);
    }
    if (!res.error && res.data?.length) {
      const items = res.data.map((r: Record<string, unknown>) => {
        const comic = mapComic(r);
        const emb = Array.isArray(r.embedding)
          ? (r.embedding as unknown[]).map(Number).filter(Number.isFinite)
          : null;
        return {
          comic,
          authorName: authorName.get(comic.authorId) ?? "",
          categoryNames: comic.categoryIds
            .map((id) => catName.get(id))
            .filter((x): x is string => Boolean(x)),
          embedding: emb && emb.length ? emb : null,
        };
      });
      return { items, source: "supabase", hasEmbeddingColumn };
    }
  }
  const catName = new Map(seedCategories.map((c) => [c.id, c.name]));
  const authorName = new Map(seedAuthors.map((a) => [a.id, a.name]));
  const items = seedComics
    .filter((c) => c.status === "ongoing" || c.status === "completed")
    .map((comic) => ({
      comic,
      authorName: authorName.get(comic.authorId) ?? "",
      categoryNames: comic.categoryIds
        .map((id) => catName.get(id))
        .filter((x): x is string => Boolean(x)),
      embedding: null,
    }));
  return { items, source: "seed", hasEmbeddingColumn: false };
}
