import type { Comic } from "./types";

/**
 * Lõi tìm kiếm/gợi ý thuần (không secret, dùng được cả server lẫn client
 * làm fallback): chuẩn hóa tiếng Việt bỏ dấu, chấm điểm từ khóa theo
 * token, cosine cho embedding Gemini.
 */

export interface SearchableComic {
  comic: Comic;
  authorName: string;
  categoryNames: string[];
  embedding?: number[] | null;
}

export interface ScoredComic {
  comic: Comic;
  score: number;
  /** true khi điểm ngữ nghĩa AI đóng góp đáng kể vào kết quả này. */
  ai: boolean;
}

/** Bỏ dấu tiếng Việt + thường hóa: "Tu Tiên" → "tu tien", "Đạo" → "dao". */
export function normalizeVi(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenize(text: string): string[] {
  const norm = normalizeVi(text);
  return norm ? norm.split(" ") : [];
}

/**
 * Điểm từ khóa 0..~1: khớp token trên tiêu đề nặng nhất, rồi thể loại,
 * tác giả, mô tả. Khớp nguyên cụm trong tiêu đề thưởng thêm.
 */
/** Từ đồng nghĩa hay gặp khi độc giả mô tả truyện (đã bỏ dấu). */
const SYNONYMS: Record<string, string[]> = {
  "tu tien": ["vo hiep", "huyen huyen", "linh khi", "tu luyen"],
  "bao thu": ["tra thu", "doi lai"],
  "tra thu": ["bao thu"],
  "main": [],
  "gia heo": ["an than"],
  "giau nghe": ["an cu", "gia vo"],
  "trong sinh": ["trung sinh", "song lai"],
  "xuyen khong": ["trung sinh", "huyen huyen"],
  "tong tai": ["ngon tinh"],
  "he thong": ["bang thuoc tinh", "len cap"],
};

export function keywordScore(query: string, item: SearchableComic): number {
  const baseTokens = tokenize(query);
  if (baseTokens.length === 0) return 0;
  // Token gốc trọng số 1, token đồng nghĩa 0.7; token rất ngắn (tu, ta,
  // co...) khớp khắp nơi nên hạ trọng số để tránh nhiễu.
  const weighted: [string, number][] = baseTokens.map((t) => [
    t,
    t.length <= 2 ? 0.35 : 1,
  ]);
  const qNorm0 = normalizeVi(query);
  for (const [phrase, syns] of Object.entries(SYNONYMS)) {
    if (!qNorm0.includes(phrase)) continue;
    for (const syn of syns) {
      for (const t of syn.split(" ")) weighted.push([t, 0.7]);
    }
  }
  const qTokens = weighted;
  const qNorm = normalizeVi(query);
  const title = normalizeVi(item.comic.title);
  const cats = normalizeVi(item.categoryNames.join(" "));
  const author = normalizeVi(item.authorName);
  const synopsis = normalizeVi(item.comic.synopsis);

  const fields: [string, number][] = [
    [title, 1.0],
    [cats, 0.55],
    [author, 0.5],
    [synopsis, 0.35],
  ];
  let score = 0;
  let weightSum = 0;
  for (const [token, tokenWeight] of qTokens) {
    weightSum += tokenWeight;
    let best = 0;
    for (const [field, weight] of fields) {
      if (!field) continue;
      if (field.split(" ").includes(token)) best = Math.max(best, weight);
      else if (token.length >= 3 && field.includes(token)) {
        best = Math.max(best, weight * 0.6); // khớp một phần (gõ thiếu chữ)
      }
    }
    score += best * tokenWeight;
  }
  score /= Math.max(weightSum, 0.001);
  if (qNorm.length >= 3 && title.includes(qNorm)) score += 0.35;
  else if (qNorm.length >= 3 && synopsis.includes(qNorm)) score += 0.12;
  return Math.min(score, 1.35);
}

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

/** Văn bản đem nhúng embedding cho một truyện. */
export function comicEmbedText(item: SearchableComic): string {
  return [
    item.comic.title,
    item.categoryNames.length ? `Thể loại: ${item.categoryNames.join(", ")}` : "",
    item.authorName ? `Tác giả: ${item.authorName}` : "",
    item.comic.synopsis,
  ].filter(Boolean).join("\n").slice(0, 4000);
}

/**
 * Xếp hạng tìm kiếm: trộn điểm từ khóa với điểm ngữ nghĩa (nếu có
 * embedding câu hỏi). Không embedding → thuần từ khóa.
 */
export function rankSearch(
  query: string,
  items: SearchableComic[],
  queryEmbedding: number[] | null,
  limit = 24,
): ScoredComic[] {
  const scored = items.map((item) => {
    const kw = keywordScore(query, item);
    let semantic = 0;
    let ai = false;
    if (queryEmbedding && item.embedding?.length) {
      semantic = Math.max(0, cosine(queryEmbedding, item.embedding));
      // Cosine truyện liên quan thường >0.55 với gemini-embedding-001.
      ai = semantic >= 0.55;
    }
    const score = queryEmbedding
      ? kw * 0.45 + semantic * 0.75
      : kw;
    return { comic: item.comic, score, ai, kw, semantic };
  });
  return scored
    .filter((s) => s.kw > 0.14 || s.semantic >= 0.55)
    .sort((a, b) => b.score - a.score || b.comic.views - a.comic.views)
    .slice(0, limit)
    .map(({ comic, score, ai }) => ({
      comic, score: Math.round(score * 1000) / 1000, ai,
    }));
}

/**
 * Truyện tương tự: ưu tiên cosine embedding; thiếu embedding thì theo
 * thể loại chung + rating + lượt đọc.
 */
export function rankSimilar(
  target: SearchableComic,
  items: SearchableComic[],
  limit = 6,
): { results: ScoredComic[]; mode: "semantic" | "category" } {
  const others = items.filter((i) => i.comic.id !== target.comic.id);
  const withEmb = others.filter((i) => i.embedding?.length);
  if (target.embedding?.length && withEmb.length >= 3) {
    const results = withEmb
      .map((i) => ({
        comic: i.comic,
        score: Math.round(cosine(target.embedding!, i.embedding!) * 1000) / 1000,
        ai: true,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
    return { results, mode: "semantic" };
  }
  const targetCats = new Set(target.comic.categoryIds);
  const maxViews = Math.max(1, ...others.map((i) => i.comic.views));
  const results = others
    .map((i) => {
      const shared = i.comic.categoryIds.filter((c) => targetCats.has(c)).length;
      const catScore = targetCats.size
        ? shared / Math.max(targetCats.size, i.comic.categoryIds.length, 1)
        : 0;
      const score =
        catScore * 0.65 +
        (i.comic.rating / 10) * 0.2 +
        (Math.log10(i.comic.views + 1) / Math.log10(maxViews + 1)) * 0.15;
      return { comic: i.comic, score: Math.round(score * 1000) / 1000, ai: false };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  return { results, mode: "category" };
}
